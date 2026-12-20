import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getExtAppSdk,
  type ExtAppEntityMetadata,
  type ExtAppFilterNode,
  type ExtAppPickedRecord,
  type ExtAppSdk,
  type ExtAppSortSpec,
} from '@77hub/app-sdk';
import type {
  BillListColumn,
  BillListFilterDef,
  BillListFilterValue,
  BillListRow,
} from './types';

export interface UseBillListOptions<T extends BillListRow> {
  entity: string;
  columns: readonly BillListColumn<T>[];
  statusField?: string;
  defaultStatus?: string;
  searchFields?: readonly string[];
  filters?: readonly BillListFilterDef[];
  baseFilter?: ExtAppFilterNode;
  defaultSorts?: readonly ExtAppSortSpec[];
  extraFields?: readonly string[];
  pageSize?: number;
  refreshKey?: number | string;
  sdk?: ExtAppSdk;
}

export function getValueByPath(row: Record<string, unknown>, path: string): unknown {
  if (path in row) return row[path];
  if (!path.includes('.')) return undefined;
  let current: unknown = row;
  for (const segment of path.split('.')) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function isPickedArray(value: BillListFilterValue): value is readonly ExtAppPickedRecord[] {
  if (!Array.isArray(value)) return false;
  const arr: readonly unknown[] = value;
  return arr.length === 0 || (typeof arr[0] === 'object' && arr[0] !== null);
}

function buildCombinedFilter(params: {
  baseFilter?: ExtAppFilterNode;
  statusField?: string;
  activeStatus: string;
  searchFields?: readonly string[];
  debouncedKeyword: string;
  filters?: readonly BillListFilterDef[];
  filterValues: Record<string, BillListFilterValue>;
}): ExtAppFilterNode | undefined {
  const {
    baseFilter,
    statusField,
    activeStatus,
    searchFields,
    debouncedKeyword,
    filters,
    filterValues,
  } = params;

  const children: ExtAppFilterNode[] = [];
  if (baseFilter) children.push(baseFilter);

  if (statusField && activeStatus && activeStatus !== 'ALL') {
    children.push({ field: statusField, op: 'eq', value: activeStatus });
  }

  const kw = debouncedKeyword.trim();
  if (kw && searchFields && searchFields.length > 0) {
    if (searchFields.length === 1) {
      children.push({ field: searchFields[0], op: 'like', value: kw });
    } else {
      children.push({
        logic: 'or',
        children: searchFields.map((f) => ({ field: f, op: 'like' as const, value: kw })),
      });
    }
  }

  for (const def of filters ?? []) {
    const val = filterValues[def.field];
    if (val === undefined || val === '') continue;

    if (def.type === 'text' && typeof val === 'string' && val.trim()) {
      children.push({ field: def.field, op: def.op ?? 'like', value: val.trim() });
    } else if (def.type === 'select' && typeof val === 'string' && val) {
      children.push({ field: def.field, op: 'eq', value: val });
    } else if (def.type === 'date' && typeof val === 'string' && val) {
      children.push({ field: def.field, op: 'eq', value: val });
    } else if (def.type === 'dateRange' && Array.isArray(val) && typeof val[0] === 'string') {
      const [start, end] = val as [string, string];
      if (start && end) {
        children.push({ field: def.field, op: 'between', value: [start, end] });
      } else if (start) {
        children.push({ field: def.field, op: 'gte', value: start });
      } else if (end) {
        children.push({ field: def.field, op: 'lte', value: end });
      }
    } else if (def.type === 'picker' && isPickedArray(val) && val.length > 0) {
      const ids = val.map((r) => r.id).filter(Boolean);
      if (ids.length === 1) {
        children.push({ field: def.field, op: 'eq', value: ids[0] });
      } else if (ids.length > 1) {
        children.push({ field: def.field, op: 'in', value: ids });
      }
    }
  }

  if (children.length === 0) return undefined;
  if (children.length === 1) return children[0];
  return { logic: 'and', children };
}

export function useBillList<T extends BillListRow = BillListRow>({
  entity,
  columns,
  statusField,
  defaultStatus = 'ALL',
  searchFields,
  filters,
  baseFilter,
  defaultSorts,
  extraFields,
  pageSize = 20,
  refreshKey,
  sdk,
}: UseBillListOptions<T>) {
  const safePageSize = Math.max(1, Math.min(200, Math.trunc(pageSize)));
  const [items, setItems] = useState<readonly T[]>([]);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [activeStatus, setActiveStatus] = useState(defaultStatus);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, BillListFilterValue>>({});
  const [sorts, setSorts] = useState<readonly ExtAppSortSpec[]>(defaultSorts ?? []);

  const [metadata, setMetadata] = useState<ExtAppEntityMetadata | null>(null);
  const seqRef = useRef(0);

  // 关键词输入 300ms 防抖
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  // 拉取实体元数据用于字段名与枚举标签自动翻译（按 entity 变更触发）
  useEffect(() => {
    if (!entity) return;
    let active = true;
    const resolvedSdk = sdk ?? getExtAppSdk();
    const controller = new AbortController();

    resolvedSdk.data
      .describeEntity(entity, { signal: controller.signal })
      .then((meta) => {
        if (active) setMetadata(meta);
      })
      .catch(() => {
        // 元数据翻译失败不阻塞列表查询，自动回退原始字段名
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [entity, sdk]);

  const { fieldLabelMap, enumLabelMap, fieldEnumOptionsMap } = useMemo(() => {
    const labels = new Map<string, string>();
    const enums = new Map<string, Map<string, string>>();
    const options = new Map<string, readonly { value: string; label: string }[]>();

    for (const f of metadata?.fields ?? []) {
      if (f.title) labels.set(f.name, f.title);
      if (f.enumOptions && f.enumOptions.length > 0) {
        const m = new Map<string, string>();
        const optList: { value: string; label: string }[] = [];
        for (const opt of f.enumOptions) {
          m.set(opt.value, opt.title);
          if (opt.value.includes('.')) {
            m.set(opt.value.slice(opt.value.lastIndexOf('.') + 1), opt.title);
          }
          optList.push({ value: opt.value, label: opt.title });
        }
        enums.set(f.name, m);
        options.set(f.name, optList);
      }
    }
    return { fieldLabelMap: labels, enumLabelMap: enums, fieldEnumOptionsMap: options };
  }, [metadata]);

  const getFieldLabel = useCallback(
    (field: string, fallback?: string): string => {
      if (fallback) return fallback;
      const direct = fieldLabelMap.get(field);
      if (direct) return direct;
      if (field.includes('.')) {
        const root = field.split('.')[0];
        return fieldLabelMap.get(`${root}Id`) ?? fieldLabelMap.get(root) ?? field;
      }
      return field;
    },
    [fieldLabelMap],
  );

  const getEnumLabel = useCallback(
    (field: string, value: unknown): string => {
      if (value === null || value === undefined || value === '') return '-';
      const str = String(value);
      const map = enumLabelMap.get(field);
      if (map?.has(str)) return map.get(str)!;
      if (str.includes('.')) {
        const short = str.slice(str.lastIndexOf('.') + 1);
        if (map?.has(short)) return map.get(short)!;
      }
      return str;
    },
    [enumLabelMap],
  );

  const requestFields = useMemo(() => {
    const set = new Set<string>(['id']);
    for (const col of columns) set.add(col.field);
    if (statusField) set.add(statusField);
    for (const f of extraFields ?? []) set.add(f);
    return Array.from(set);
  }, [columns, statusField, extraFields]);

  const combinedFilter = useMemo(
    () =>
      buildCombinedFilter({
        baseFilter,
        statusField,
        activeStatus,
        searchFields,
        debouncedKeyword,
        filters,
        filterValues,
      }),
    [baseFilter, statusField, activeStatus, searchFields, debouncedKeyword, filters, filterValues],
  );

  const fetchList = useCallback(async () => {
    if (!entity) return;
    const seq = ++seqRef.current;
    const resolvedSdk = sdk ?? getExtAppSdk();
    setLoading(true);
    setError(null);

    try {
      const res = await resolvedSdk.data.findMany<T>(entity, {
        fields: requestFields,
        ...(combinedFilter ? { filter: combinedFilter } : {}),
        ...(sorts.length > 0 ? { sorts } : {}),
        limit: safePageSize,
        offset: (page - 1) * safePageSize,
        signal: resolvedSdk.lifecycle.signal,
      });
      if (seq !== seqRef.current) return;
      setItems(res.items ?? []);
      setTotal(res.total);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(err);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [entity, sdk, requestFields, combinedFilter, sorts, safePageSize, page]);

  useEffect(() => {
    void fetchList();
  }, [fetchList, refreshKey]);

  const handleStatusChange = useCallback((nextStatus: string) => {
    setActiveStatus(nextStatus);
    setPage(1);
  }, []);

  const setFilterValue = useCallback((field: string, value: BillListFilterValue) => {
    setFilterValues((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setKeyword('');
    setDebouncedKeyword('');
    setFilterValues({});
    setActiveStatus(defaultStatus);
    setPage(1);
  }, [defaultStatus]);

  const toggleSort = useCallback((field: string) => {
    setSorts((prev) => {
      const current = prev[0];
      if (!current || current.field !== field) {
        return [{ field, desc: true }];
      }
      if (current.desc) {
        return [{ field, desc: false }];
      }
      return [];
    });
    setPage(1);
  }, []);

  const totalPages =
    typeof total === 'number' ? Math.max(1, Math.ceil(total / safePageSize)) : undefined;
  const hasNextPage =
    totalPages !== undefined ? page < totalPages : items.length >= safePageSize;

  return {
    items,
    total,
    page,
    pageSize: safePageSize,
    totalPages,
    hasNextPage,
    loading,
    error,
    metadata,
    activeStatus,
    keyword,
    filterValues,
    sorts,
    fieldEnumOptionsMap,
    setPage,
    setKeyword,
    setActiveStatus: handleStatusChange,
    setFilterValue,
    resetFilters,
    toggleSort,
    reload: fetchList,
    getFieldLabel,
    getEnumLabel,
  };
}
