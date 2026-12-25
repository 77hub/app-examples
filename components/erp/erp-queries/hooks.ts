import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getExtAppSdk, type ExtAppSdk } from '@77hub/app-sdk';
import { fetchActiveRecords } from './queries';
import type {
  BillTypeOption,
  DepartmentOption,
  ErpQueryHookResult,
  ErpQueryResult,
  OrgOption,
  UseActiveRecordsOptions,
  UseBillTypesOptions,
  UseDepartmentsOptions,
  UseOrgsOptions,
  UseUsersOptions,
  UserOption,
} from './types';

function stableSerialize(value: unknown): string {
  if (value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { name?: unknown; code?: unknown };
  return rec.name === 'AbortError' || rec.code === 'ABORTED';
}

function useErpQueryRunner<T>(
  sdkProp: ExtAppSdk | undefined,
  enabled: boolean,
  depsKey: string,
  fetcher: (sdk: ExtAppSdk, signal: AbortSignal) => Promise<ErpQueryResult<T>>,
): ErpQueryHookResult<T> {
  const [items, setItems] = useState<readonly T[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [manualTick, setManualTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seqRef = useRef(0);

  const reload = useCallback(() => {
    setManualTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      seqRef.current += 1;
      setItems([]);
      setTruncated(false);
      setLoading(false);
      setError(null);
      return;
    }

    const activeSdk = sdkProp ?? getExtAppSdk();
    const seq = ++seqRef.current;
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    void fetcherRef
      .current(activeSdk, controller.signal)
      .then((res) => {
        if (seq !== seqRef.current || controller.signal.aborted) return;
        setItems(res.items);
        setTruncated(Boolean(res.truncated));
      })
      .catch((err) => {
        if (seq !== seqRef.current || controller.signal.aborted || isAbortError(err)) return;
        setError(err);
      })
      .finally(() => {
        if (seq === seqRef.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [sdkProp, enabled, depsKey, manualTick]);

  return { items, loading, error, truncated, reload };
}

/**
 * 基于 `sdk.directory.listOrgs` 查询当前用户授权范围内的有效业务单元（`OperationUnit`）。
 *
 * 自动排除虚拟/停用组织；传入 `authCheck: { objectType, actionId }` 时服务端同步校验功能权限与业务模块启用（超管同样生效）。
 */
export function useOrgs(options?: UseOrgsOptions): ErpQueryHookResult<OrgOption> {
  const enabled = options?.enabled ?? true;
  const depsKey = useMemo(
    () =>
      stableSerialize({
        roles: options?.roles,
        authCheck: options?.authCheck,
        bizDate: options?.bizDate,
        includeDisabled: options?.includeDisabled,
        keyword: options?.keyword,
        ensureSelectedId: options?.ensureSelectedId,
        extraFields: options?.extraFields,
        limit: options?.limit,
        refreshKey: options?.refreshKey,
      }),
    [
      options?.roles,
      options?.authCheck,
      options?.bizDate,
      options?.includeDisabled,
      options?.keyword,
      options?.ensureSelectedId,
      options?.extraFields,
      options?.limit,
      options?.refreshKey,
    ],
  );

  return useErpQueryRunner<OrgOption>(options?.sdk, enabled, depsKey, (sdk, signal) =>
    sdk.directory.listOrgs({
      ...(options?.roles !== undefined ? { roles: options.roles } : {}),
      ...(options?.authCheck !== undefined ? { authCheck: options.authCheck } : {}),
      ...(options?.bizDate !== undefined ? { bizDate: options.bizDate } : {}),
      ...(options?.includeDisabled !== undefined ? { includeDisabled: options.includeDisabled } : {}),
      ...(options?.keyword !== undefined ? { keyword: options.keyword } : {}),
      ...(options?.ensureSelectedId !== undefined
        ? { ensureSelectedId: options.ensureSelectedId }
        : {}),
      ...(options?.extraFields !== undefined ? { extraFields: options.extraFields } : {}),
      ...(options?.limit !== undefined ? { limit: options.limit } : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      signal,
    }),
  );
}

/**
 * 基于 `sdk.directory.listDepartments` 查询当前用户授权组织下的有效部门（服务端自动完成 `orgId → 法人组织` 换算）。
 */
export function useDepartments(
  options?: UseDepartmentsOptions,
): ErpQueryHookResult<DepartmentOption> {
  const enabled = options?.enabled ?? true;
  const depsKey = useMemo(
    () =>
      stableSerialize({
        orgId: options?.orgId,
        legalEntityOrgId: options?.legalEntityOrgId,
        allowAllAuthorizedOrgs: options?.allowAllAuthorizedOrgs,
        parentDepartmentId: options?.parentDepartmentId,
        includeParentInSubtree: options?.includeParentInSubtree,
        leafOnly: options?.leafOnly,
        bizDate: options?.bizDate,
        includeDisabled: options?.includeDisabled,
        keyword: options?.keyword,
        ensureSelectedId: options?.ensureSelectedId,
        extraFields: options?.extraFields,
        limit: options?.limit,
        refreshKey: options?.refreshKey,
      }),
    [
      options?.orgId,
      options?.legalEntityOrgId,
      options?.allowAllAuthorizedOrgs,
      options?.parentDepartmentId,
      options?.includeParentInSubtree,
      options?.leafOnly,
      options?.bizDate,
      options?.includeDisabled,
      options?.keyword,
      options?.ensureSelectedId,
      options?.extraFields,
      options?.limit,
      options?.refreshKey,
    ],
  );

  return useErpQueryRunner<DepartmentOption>(options?.sdk, enabled, depsKey, (sdk, signal) =>
    sdk.directory.listDepartments({
      ...(options?.orgId !== undefined ? { orgId: options.orgId } : {}),
      ...(options?.legalEntityOrgId !== undefined
        ? { legalEntityOrgId: options.legalEntityOrgId }
        : {}),
      ...(options?.allowAllAuthorizedOrgs !== undefined
        ? { allowAllAuthorizedOrgs: options.allowAllAuthorizedOrgs }
        : {}),
      ...(options?.parentDepartmentId !== undefined
        ? { parentDepartmentId: options.parentDepartmentId }
        : {}),
      ...(options?.includeParentInSubtree !== undefined
        ? { includeParentInSubtree: options.includeParentInSubtree }
        : {}),
      ...(options?.leafOnly !== undefined ? { leafOnly: options.leafOnly } : {}),
      ...(options?.bizDate !== undefined ? { bizDate: options.bizDate } : {}),
      ...(options?.includeDisabled !== undefined ? { includeDisabled: options.includeDisabled } : {}),
      ...(options?.keyword !== undefined ? { keyword: options.keyword } : {}),
      ...(options?.ensureSelectedId !== undefined
        ? { ensureSelectedId: options.ensureSelectedId }
        : {}),
      ...(options?.extraFields !== undefined ? { extraFields: options.extraFields } : {}),
      ...(options?.limit !== undefined ? { limit: options.limit } : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      signal,
    }),
  );
}

/**
 * 基于 `sdk.directory.listUsers` 按组织/部门查询人员（兼容兼职、默认过滤系统账号与离职停用，扩展字段走 FieldControl 脱敏）。
 */
export function useUsers(options?: UseUsersOptions): ErpQueryHookResult<UserOption> {
  const enabled = options?.enabled ?? true;
  const depsKey = useMemo(
    () =>
      stableSerialize({
        orgId: options?.orgId,
        legalEntityOrgId: options?.legalEntityOrgId,
        departmentId: options?.departmentId,
        includeSubDepartments: options?.includeSubDepartments,
        includePartTime: options?.includePartTime,
        bizUserOnly: options?.bizUserOnly,
        loginUserOnly: options?.loginUserOnly,
        includeSystemUsers: options?.includeSystemUsers,
        requireScope: options?.requireScope,
        bizDate: options?.bizDate,
        includeDisabled: options?.includeDisabled,
        keyword: options?.keyword,
        ensureSelectedId: options?.ensureSelectedId,
        extraFields: options?.extraFields,
        limit: options?.limit,
        refreshKey: options?.refreshKey,
      }),
    [
      options?.orgId,
      options?.legalEntityOrgId,
      options?.departmentId,
      options?.includeSubDepartments,
      options?.includePartTime,
      options?.bizUserOnly,
      options?.loginUserOnly,
      options?.includeSystemUsers,
      options?.requireScope,
      options?.bizDate,
      options?.includeDisabled,
      options?.keyword,
      options?.ensureSelectedId,
      options?.extraFields,
      options?.limit,
      options?.refreshKey,
    ],
  );

  return useErpQueryRunner<UserOption>(options?.sdk, enabled, depsKey, (sdk, signal) =>
    sdk.directory.listUsers({
      ...(options?.orgId !== undefined ? { orgId: options.orgId } : {}),
      ...(options?.legalEntityOrgId !== undefined
        ? { legalEntityOrgId: options.legalEntityOrgId }
        : {}),
      ...(options?.departmentId !== undefined ? { departmentId: options.departmentId } : {}),
      ...(options?.includeSubDepartments !== undefined
        ? { includeSubDepartments: options.includeSubDepartments }
        : {}),
      ...(options?.includePartTime !== undefined ? { includePartTime: options.includePartTime } : {}),
      ...(options?.bizUserOnly !== undefined ? { bizUserOnly: options.bizUserOnly } : {}),
      ...(options?.loginUserOnly !== undefined ? { loginUserOnly: options.loginUserOnly } : {}),
      ...(options?.includeSystemUsers !== undefined
        ? { includeSystemUsers: options.includeSystemUsers }
        : {}),
      ...(options?.requireScope !== undefined ? { requireScope: options.requireScope } : {}),
      ...(options?.bizDate !== undefined ? { bizDate: options.bizDate } : {}),
      ...(options?.includeDisabled !== undefined ? { includeDisabled: options.includeDisabled } : {}),
      ...(options?.keyword !== undefined ? { keyword: options.keyword } : {}),
      ...(options?.ensureSelectedId !== undefined
        ? { ensureSelectedId: options.ensureSelectedId }
        : {}),
      ...(options?.extraFields !== undefined ? { extraFields: options.extraFields } : {}),
      ...(options?.limit !== undefined ? { limit: options.limit } : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      signal,
    }),
  );
}

/**
 * 基于 `sdk.directory.listBillTypes` 查询指定单据对象（如 `'PurOrder'` 或自定义单据 `'Cs*'`）的可用单据类型及业务类型。
 */
export function useBillTypes(
  objectType: string,
  options?: UseBillTypesOptions,
): ErpQueryHookResult<BillTypeOption> {
  const enabled = (options?.enabled ?? true) && Boolean(objectType.trim());
  const depsKey = useMemo(
    () =>
      stableSerialize({
        objectType,
        authActionId: options?.authActionId,
        orgId: options?.orgId,
        includeDisabled: options?.includeDisabled,
        keyword: options?.keyword,
        limit: options?.limit,
        refreshKey: options?.refreshKey,
      }),
    [
      objectType,
      options?.authActionId,
      options?.orgId,
      options?.includeDisabled,
      options?.keyword,
      options?.limit,
      options?.refreshKey,
    ],
  );

  return useErpQueryRunner<BillTypeOption>(options?.sdk, enabled, depsKey, (sdk, signal) =>
    sdk.directory.listBillTypes(objectType, {
      ...(options?.authActionId !== undefined ? { authActionId: options.authActionId } : {}),
      ...(options?.orgId !== undefined ? { orgId: options.orgId } : {}),
      ...(options?.includeDisabled !== undefined ? { includeDisabled: options.includeDisabled } : {}),
      ...(options?.keyword !== undefined ? { keyword: options.keyword } : {}),
      ...(options?.limit !== undefined ? { limit: options.limit } : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      signal,
    }),
  );
}

/**
 * 通用有效档案 / 单据查询 Hook（基于 `sdk.data.buildActiveFilter` + `sdk.data.findMany`）。
 */
export function useActiveRecords<
  T extends { readonly id: string } = Record<string, unknown> & { readonly id: string },
>(
  entity: string,
  options: UseActiveRecordsOptions,
): ErpQueryHookResult<T> {
  const enabled = (options.enabled ?? true) && Boolean(entity.trim());
  const depsKey = useMemo(
    () =>
      stableSerialize({
        entity,
        fields: options.fields,
        bizDate: options.bizDate,
        includeClosed: options.includeClosed,
        activeMode: options.activeMode,
        leafOnly: options.leafOnly,
        subtreeParentId: options.subtreeParentId,
        idPathField: options.idPathField,
        keyword: options.keyword,
        searchFields: options.searchFields,
        extraFilter: options.extraFilter,
        sorts: options.sorts,
        ensureSelectedId: options.ensureSelectedId,
        limit: options.limit,
        offset: options.offset,
        refreshKey: options.refreshKey,
      }),
    [
      entity,
      options.fields,
      options.bizDate,
      options.includeClosed,
      options.activeMode,
      options.leafOnly,
      options.subtreeParentId,
      options.idPathField,
      options.keyword,
      options.searchFields,
      options.extraFilter,
      options.sorts,
      options.ensureSelectedId,
      options.limit,
      options.offset,
      options.refreshKey,
    ],
  );

  return useErpQueryRunner<T>(options.sdk, enabled, depsKey, (sdk, signal) =>
    fetchActiveRecords<T>(sdk, entity, {
      fields: options.fields,
      bizDate: options.bizDate,
      includeClosed: options.includeClosed,
      activeMode: options.activeMode,
      leafOnly: options.leafOnly,
      subtreeParentId: options.subtreeParentId,
      idPathField: options.idPathField,
      keyword: options.keyword,
      searchFields: options.searchFields,
      extraFilter: options.extraFilter,
      sorts: options.sorts,
      ensureSelectedId: options.ensureSelectedId,
      limit: options.limit,
      offset: options.offset,
      signal,
    }),
  );
}
