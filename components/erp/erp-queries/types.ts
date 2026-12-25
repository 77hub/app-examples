import type {
  ExtAppActiveFilterMode,
  ExtAppDirectoryAuthCheck,
  ExtAppDirectoryBillTypeItem,
  ExtAppDirectoryBusinessTypeItem,
  ExtAppDirectoryDepartmentItem,
  ExtAppDirectoryListBillTypesOptions,
  ExtAppDirectoryListDepartmentsOptions,
  ExtAppDirectoryListOrgsOptions,
  ExtAppDirectoryListResult,
  ExtAppDirectoryListUsersOptions,
  ExtAppDirectoryOrgItem,
  ExtAppDirectoryOrgRole,
  ExtAppDirectoryUserItem,
  ExtAppFilterNode,
  ExtAppSdk,
  ExtAppSortSpec,
} from '@77hub/app-sdk';

export type OrgRoleType = ExtAppDirectoryOrgRole;
export type ActiveFilterMode = ExtAppActiveFilterMode;
export type ErpAuthFilterOption = ExtAppDirectoryAuthCheck;
export type ErpQueryResult<T> = ExtAppDirectoryListResult<T>;

export type OrgOption = ExtAppDirectoryOrgItem;
export type DepartmentOption = ExtAppDirectoryDepartmentItem;
export type UserOption = ExtAppDirectoryUserItem;
export type BusinessTypeOption = ExtAppDirectoryBusinessTypeItem;
export type BillTypeOption = ExtAppDirectoryBillTypeItem;

/** 统一 React Hook 返回结构 */
export interface ErpQueryHookResult<T> extends ErpQueryResult<T> {
  readonly loading: boolean;
  readonly error: unknown;
  readonly reload: () => void;
}

export interface ErpHookControlOptions {
  readonly sdk?: ExtAppSdk;
  /** 为 false 时暂不发请求，默认 true */
  readonly enabled?: boolean;
  readonly refreshKey?: number | string;
}

export type UseOrgsOptions = Omit<ExtAppDirectoryListOrgsOptions, 'signal'> &
  ErpHookControlOptions;

export type UseDepartmentsOptions = Omit<ExtAppDirectoryListDepartmentsOptions, 'signal'> &
  ErpHookControlOptions;

export type UseUsersOptions = Omit<ExtAppDirectoryListUsersOptions, 'signal'> &
  ErpHookControlOptions;

export type UseBillTypesOptions = Omit<ExtAppDirectoryListBillTypesOptions, 'signal'> &
  ErpHookControlOptions;

export interface FetchActiveRecordsOptions {
  readonly fields: readonly string[];
  /** 业务日期（省略时默认取 SDK 上下文 bizDate） */
  readonly bizDate?: string | number | Date;
  /** 单据类实体是否包含已关闭单据（`BillStatus.closed`），默认 false */
  readonly includeClosed?: boolean;
  /** 显式覆写有效过滤策略，默认 `'auto'`（交由 `sdk.data.buildActiveFilter` 自动推导） */
  readonly activeMode?: ActiveFilterMode;
  /** 是否仅选末级节点（附加 `isLeaf = true`，适用于科目/分类/部门等树形档案） */
  readonly leafOnly?: boolean;
  /** 配合树形档案按父节点 `idPath` 过滤子树 */
  readonly subtreeParentId?: string;
  /** 子树路径字段名，默认 `'idPath'` */
  readonly idPathField?: string;
  readonly keyword?: string;
  readonly searchFields?: readonly string[];
  readonly extraFilter?: ExtAppFilterNode;
  readonly sorts?: readonly ExtAppSortSpec[];
  /** 若当前已选记录 ID 不在结果中，按 `id` 补查一条并前置 */
  readonly ensureSelectedId?: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly signal?: AbortSignal;
}

export type UseActiveRecordsOptions = Omit<FetchActiveRecordsOptions, 'signal'> &
  ErpHookControlOptions;
