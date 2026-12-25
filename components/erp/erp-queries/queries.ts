import type { ExtAppSdk } from '@77hub/app-sdk';
import {
  buildKeywordFilter,
  buildSubtreeFilter,
  clampQueryLimit,
  mergeFilters,
} from './filters';
import type { ErpQueryResult, FetchActiveRecordsOptions } from './types';

/**
 * 通用「有效档案 / 单据」查询封装：直接调用平台 `sdk.data.buildActiveFilter`
 * 自动兼容全部标准档案、标准单据、自定义对象 `Cs*` 与未来新增实体，并可选支持 `ensureSelectedId` 回显。
 *
 * 注：
 * - ERP 组织 / 部门 / 人员 / 单据类型请直接使用 `sdk.directory.*`（或对应的 `useOrgs` / `useDepartments` / `useUsers` / `useBillTypes`）；
 * - 档案数据量大于 200 条或需跨组织查询管控档案时，请优先使用 `sdk.picker.selectRecords`。
 */
export async function fetchActiveRecords<
  T extends { readonly id: string } = Record<string, unknown> & { readonly id: string },
>(
  sdk: ExtAppSdk,
  entity: string,
  options: FetchActiveRecordsOptions,
): Promise<ErpQueryResult<T>> {
  const safeEntity = entity.trim();
  if (!safeEntity) return { items: [], truncated: false };

  const limit = clampQueryLimit(options.limit, 100);
  const signal = options.signal;
  const fields = options.fields.includes('id') ? [...options.fields] : ['id', ...options.fields];

  const activeFilter = await sdk.data.buildActiveFilter(safeEntity, {
    ...(options.bizDate !== undefined ? { bizDate: options.bizDate } : {}),
    ...(options.includeClosed !== undefined ? { includeClosed: options.includeClosed } : {}),
    ...(options.activeMode !== undefined ? { mode: options.activeMode } : {}),
    ...(signal ? { signal } : {}),
  });

  const filter = mergeFilters(
    activeFilter,
    options.leafOnly ? { field: 'isLeaf', op: 'eq', value: true } : undefined,
    options.subtreeParentId
      ? buildSubtreeFilter(options.subtreeParentId, options.idPathField ?? 'idPath')
      : undefined,
    buildKeywordFilter(options.keyword, options.searchFields ?? []),
    options.extraFilter,
  );

  const res = await sdk.data.findMany<T>(safeEntity, {
    fields,
    ...(filter ? { filter } : {}),
    ...(options.sorts && options.sorts.length > 0 ? { sorts: [...options.sorts] } : {}),
    ...(options.offset && options.offset > 0 ? { offset: options.offset } : {}),
    limit,
    ...(signal ? { signal } : {}),
  });

  const truncated = res.items.length >= limit;
  let items: readonly T[] = res.items;

  const selectedId = (options.ensureSelectedId ?? '').trim();
  if (selectedId && !items.some((row) => row.id === selectedId)) {
    const existing = await sdk.data.findOne<T>(safeEntity, {
      fields,
      filter: { field: 'id', op: 'eq', value: selectedId },
      ...(signal ? { signal } : {}),
    });
    if (existing) {
      items = [existing, ...items];
    }
  }

  return { items, truncated };
}
