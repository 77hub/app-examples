import type React from 'react';
import type {
  ExtAppEntityMetadata,
  ExtAppFilterNode,
  ExtAppPickedRecord,
  ExtAppSdk,
  ExtAppSortSpec,
} from '@77hub/app-sdk';

export type BillListRow = Record<string, unknown> & { id?: string };

export type BillListColumnFormat = 'text' | 'money' | 'date' | 'datetime' | 'status' | 'enum';

export interface BillListRenderHelpers {
  /** 根据 sdk.data.describeEntity 自动翻译枚举值 */
  getEnumLabel: (field: string, value: unknown) => string;
  metadata: ExtAppEntityMetadata | null;
}

export interface BillListColumn<T extends BillListRow = BillListRow> {
  /** 字段路径，支持嵌套如 'vendor.name' 或扁平字段如 'code' */
  field: string;
  /** 列标题；未填时自动从 sdk.data.describeEntity 翻译 */
  label?: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  format?: BillListColumnFormat;
  currency?: string;
  decimals?: number;
  sortable?: boolean;
  render?: (value: unknown, row: T, helpers: BillListRenderHelpers) => React.ReactNode;
}

export interface BillListStatusTab {
  /** 空字符串或 'ALL' 表示全部状态 */
  value: string;
  label: string;
  count?: number;
}

export interface BillListSelectOption {
  value: string;
  label: string;
}

export interface BillListFilterBase {
  field: string;
  /** 筛选标签；未填时自动从实体元数据翻译 */
  label?: string;
  placeholder?: string;
}

export interface BillListTextFilter extends BillListFilterBase {
  type: 'text';
  op?: 'like' | 'eq';
}

export interface BillListSelectFilter extends BillListFilterBase {
  type: 'select';
  /** 不传 options 时自动读取实体元数据中的 enumOptions */
  options?: readonly BillListSelectOption[];
}

export interface BillListDateFilter extends BillListFilterBase {
  type: 'date';
}

export interface BillListDateRangeFilter extends BillListFilterBase {
  type: 'dateRange';
}

export interface BillListPickerFilter extends BillListFilterBase {
  type: 'picker';
  /** 参照目标实体名（通过 sdk.picker.selectRecords 弹出选择） */
  entityType: string;
  multiple?: boolean;
}

export type BillListFilterDef =
  | BillListTextFilter
  | BillListSelectFilter
  | BillListDateFilter
  | BillListDateRangeFilter
  | BillListPickerFilter;

export type BillListFilterValue =
  | string
  | [string, string]
  | readonly ExtAppPickedRecord[]
  | undefined;

export interface BillListRowAction<T extends BillListRow = BillListRow> {
  id: string;
  label: string;
  variant?: 'default' | 'danger';
  hidden?: (row: T) => boolean;
  disabled?: (row: T) => boolean;
  onClick: (row: T) => void;
}

export interface BillListProps<T extends BillListRow = BillListRow> {
  /** 业务实体名称（不硬编码，如由页面传入目标单据实体名） */
  entity: string;
  columns: readonly BillListColumn<T>[];
  /** 状态字段名，如 'billStatus' */
  statusField?: string;
  statusTabs?: readonly BillListStatusTab[];
  defaultStatus?: string;
  /** 参与关键词模糊搜索（OR like）的字段列表 */
  searchFields?: readonly string[];
  searchPlaceholder?: string;
  /** 可选扩展筛选器（支持 text / select / date / dateRange / picker） */
  filters?: readonly BillListFilterDef[];
  /** 固定前置过滤条件（与用户筛选以 AND 合并） */
  baseFilter?: ExtAppFilterNode;
  defaultSorts?: readonly ExtAppSortSpec[];
  /** 除 columns 与 id 之外需要额外拉取的最小字段集 */
  extraFields?: readonly string[];
  /** 每页条数，默认 20，最大 200 */
  pageSize?: number;
  rowActions?:
    | readonly BillListRowAction<T>[]
    | ((row: T) => readonly BillListRowAction<T>[]);
  onRowClick?: (row: T) => void;
  /** 工具栏右侧扩展槽位（如新建按钮） */
  toolbarExtra?: React.ReactNode;
  emptyText?: string;
  /** 外部变更该值时自动刷新当前列表 */
  refreshKey?: number | string;
  className?: string;
  /** 可选；未传时通过 getExtAppSdk() 获取 */
  sdk?: ExtAppSdk;
}
