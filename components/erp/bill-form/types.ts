import type { ExtAppSdk } from '@77hub/app-sdk';

export type BillFormFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'picker';

export interface BillFormSelectOption {
  value: string;
  label: string;
}

export interface BillFormFieldDef {
  name: string;
  label: string;
  type: BillFormFieldType;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** select 类型选项 */
  options?: readonly BillFormSelectOption[];
  /** picker 参照目标实体名 */
  pickerEntity?: string;
  /** 仅用于展示的关联名称字段（默认取 `${name}Label` 或初始对象 name） */
  pickerLabelField?: string;
  min?: number;
  max?: number;
  step?: number;
  /** 栅格跨列（1 或 2），默认 1 */
  colSpan?: 1 | 2;
  helpText?: string;
}

export type BillFormSubRowEditFlag = 'add' | 'update' | 'delete';

export interface BillFormSubRow {
  /** 前端行唯一键（未持久化行自动生成） */
  _rowKey?: string;
  /** 后端持久化明细主键 ID */
  id?: string;
  editFlag?: BillFormSubRowEditFlag;
  [key: string]: unknown;
}

export interface BillFormSubColumnDef {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'picker' | 'readonly';
  required?: boolean;
  width?: string;
  placeholder?: string;
  options?: readonly BillFormSelectOption[];
  pickerEntity?: string;
  min?: number;
  step?: number;
  decimals?: number;
  currency?: string;
}

export interface BillFormSubTableConfig {
  /** 提交至后端时的子表字段名（如 'items' 或具体明细集合字段名） */
  fieldName: string;
  title?: string;
  columns: readonly BillFormSubColumnDef[];
  /** 自动计算行小计：指定数量、单价与小计字段名（采用防浮点乘法） */
  qtyField?: string;
  priceField?: string;
  subtotalField?: string;
  /** 自定义行小计计算（优先于 qtyField * priceField） */
  computeSubtotal?: (row: BillFormSubRow) => number;
  /** 底部汇总展示的字段名列表 */
  summaryFields?: readonly string[];
  /** 新增一行时的默认值 */
  defaultRow?: () => Record<string, unknown>;
  /** 至少保留的有效行数（默认 0，设为 1 可强制录入至少一条明细） */
  minRows?: number;
  addLabel?: string;
  currency?: string;
  decimals?: number;
}

export interface BillFormSubmitPayload {
  entity: string;
  id?: string;
  data: Record<string, unknown>;
  itemsField?: string;
  items?: BillFormSubRow[];
  /** 声明日期字段名，便于配套 JSF 将日期字符串统一转换为毫秒时间戳 */
  dateFields: string[];
}

export interface BillFormSubmitResult {
  id?: string;
  code?: string;
  billStatus?: string;
  [key: string]: unknown;
}

export interface BillFormProps {
  /** 目标业务实体名称（不硬编码） */
  entity: string;
  /** 编辑态时传入单据 ID；不传则为新建草稿 */
  billId?: string;
  /** 主表字段配置 */
  fields: readonly BillFormFieldDef[];
  /** 可选子表明细配置 */
  subTable?: BillFormSubTableConfig;
  /** 初始主表数据 */
  initialValues?: Record<string, unknown>;
  /** 初始参照展示名映射（fieldName -> displayText） */
  initialPickerLabels?: Record<string, string>;
  /** 初始子表数据 */
  initialItems?: readonly BillFormSubRow[];
  /** 配套服务端函数名（未传 onSubmit 时调用 sdk.fn.invoke），默认 'erpSaveBillDraft' */
  fnName?: string;
  /** 自定义提交处理（提供后优先替代默认 sdk.fn.invoke） */
  onSubmit?: (payload: BillFormSubmitPayload) => Promise<BillFormSubmitResult | void>;
  onSuccess?: (result: BillFormSubmitResult) => void;
  onCancel?: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  readonly?: boolean;
  className?: string;
  /** 可选；未传时通过 getExtAppSdk() 获取 */
  sdk?: ExtAppSdk;
}
