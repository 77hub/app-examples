import type {
  BillListColumn,
  BillListFilterDef,
  BillListRow,
  BillListStatusTab,
} from '../../../../components/erp/bill-list';
import type {
  BillFormFieldDef,
  BillFormSubTableConfig,
} from '../../../../components/erp/bill-form';

export interface ShowcaseEntityPreset {
  entity: string;
  label: string;
  counterpartField?: string;
  counterpartIdField?: string;
  counterpartLabel?: string;
  counterpartEntity?: string;
  hasAmount: boolean;
  hasCollabCounts: boolean;
  columns: readonly BillListColumn<BillListRow>[];
  searchFields: readonly string[];
  filters: readonly BillListFilterDef[];
  extraFields: readonly string[];
  formFields: readonly BillFormFieldDef[];
  formSubTable?: BillFormSubTableConfig;
}

export const COMMON_STATUS_TABS: readonly BillListStatusTab[] = [
  { value: 'ALL', label: '全部' },
  { value: 'BillStatus.draft', label: '草稿' },
  { value: 'BillStatus.submitted', label: '已提交' },
  { value: 'BillStatus.approving', label: '审批中' },
  { value: 'BillStatus.effective', label: '已生效' },
  { value: 'BillStatus.recalled', label: '已撤回' },
  { value: 'BillStatus.closed', label: '已关闭' },
];

export const BUILTIN_ENTITY_PRESETS: readonly ShowcaseEntityPreset[] = [
  {
    entity: 'PurOrder',
    label: '采购订单',
    counterpartField: 'vendor.name',
    counterpartIdField: 'vendorId',
    counterpartLabel: '供应商',
    counterpartEntity: 'Vendor',
    hasAmount: true,
    hasCollabCounts: true,
    columns: [
      { field: 'code', label: '单据编码', sortable: true },
      { field: 'billStatus', label: '单据状态', format: 'status', sortable: true },
      { field: 'vendor.name', label: '供应商' },
      { field: 'createdOrg.name', label: '采购组织' },
      { field: 'businessDate', label: '业务日期', format: 'date', sortable: true },
      {
        field: 'originAmount',
        label: '原币价税合计',
        format: 'money',
        currency: '¥',
        align: 'right',
        sortable: true,
      },
    ],
    searchFields: ['code', 'description'],
    filters: [
      { field: 'vendorId', label: '供应商', type: 'picker', entityType: 'Vendor' },
      { field: 'businessDate', label: '业务日期', type: 'dateRange' },
    ],
    extraFields: ['vendorId', 'createdOrgId', 'description', 'attachmentsCount', 'commentsCount'],
    formFields: [
      {
        name: 'vendorId',
        label: '供应商',
        type: 'picker',
        pickerEntity: 'Vendor',
        required: true,
        placeholder: '请选择供应商',
      },
      {
        name: 'businessDate',
        label: '业务日期',
        type: 'date',
        required: true,
      },
      {
        name: 'planArrivalDate',
        label: '计划到货日期',
        type: 'date',
      },
      {
        name: 'description',
        label: '备注说明',
        type: 'textarea',
        colSpan: 2,
        placeholder: '输入采购说明或交付要求',
      },
    ],
    formSubTable: {
      fieldName: 'items',
      title: '采购订单明细',
      minRows: 1,
      qtyField: 'transQty',
      priceField: 'originPrice',
      subtotalField: 'originAmount',
      summaryFields: ['transQty', 'originAmount'],
      currency: '¥',
      addLabel: '添加存货行',
      defaultRow: () => ({ transQty: 1, originPrice: 0, originAmount: 0 }),
      columns: [
        {
          name: 'productId',
          label: '存货',
          type: 'picker',
          pickerEntity: 'Product',
          required: true,
          width: '220px',
          placeholder: '选择存货',
        },
        {
          name: 'transQty',
          label: '数量',
          type: 'number',
          required: true,
          min: 0.01,
          step: 1,
          width: '100px',
        },
        {
          name: 'originPrice',
          label: '含税单价',
          type: 'number',
          required: true,
          min: 0,
          step: 0.01,
          width: '120px',
        },
        {
          name: 'originAmount',
          label: '小计金额',
          type: 'readonly',
          currency: '¥',
          decimals: 2,
          width: '130px',
        },
        {
          name: 'description',
          label: '行备注',
          type: 'text',
          placeholder: '选填',
        },
      ],
    },
  },
  {
    entity: 'ArContract',
    label: '销售合同',
    counterpartField: 'customer.name',
    counterpartIdField: 'customerId',
    counterpartLabel: '客户',
    counterpartEntity: 'Customer',
    hasAmount: true,
    hasCollabCounts: true,
    columns: [
      { field: 'code', label: '合同编码', sortable: true },
      { field: 'billStatus', label: '单据状态', format: 'status', sortable: true },
      { field: 'customer.name', label: '客户' },
      { field: 'createdOrg.name', label: '财务组织' },
      { field: 'businessDate', label: '业务日期', format: 'date', sortable: true },
      {
        field: 'originAmount',
        label: '原币金额',
        format: 'money',
        currency: '¥',
        align: 'right',
        sortable: true,
      },
    ],
    searchFields: ['code', 'description'],
    filters: [
      { field: 'customerId', label: '客户', type: 'picker', entityType: 'Customer' },
      { field: 'businessDate', label: '业务日期', type: 'dateRange' },
    ],
    extraFields: ['customerId', 'createdOrgId', 'description', 'attachmentsCount', 'commentsCount'],
    formFields: [
      {
        name: 'customerId',
        label: '客户',
        type: 'picker',
        pickerEntity: 'Customer',
        required: true,
        placeholder: '请选择客户',
      },
      {
        name: 'businessDate',
        label: '业务日期',
        type: 'date',
        required: true,
      },
      {
        name: 'originAmount',
        label: '合同原币金额',
        type: 'number',
        min: 0,
        step: 0.01,
      },
      {
        name: 'description',
        label: '合同备注',
        type: 'textarea',
        colSpan: 2,
        placeholder: '输入合同摘要',
      },
    ],
  },
];

export function resolveEntityPreset(entityName: string): ShowcaseEntityPreset {
  const trimmed = entityName.trim();
  const matched = BUILTIN_ENTITY_PRESETS.find((item) => item.entity === trimmed);
  if (matched) return matched;

  return {
    entity: trimmed || 'PurOrder',
    label: trimmed || '自定义单据',
    hasAmount: false,
    hasCollabCounts: false,
    columns: [
      { field: 'code', label: '单据编码', sortable: true },
      { field: 'billStatus', label: '单据状态', format: 'status', sortable: true },
      { field: 'businessDate', label: '业务日期', format: 'date', sortable: true },
      { field: 'createdOrg.name', label: '所属组织' },
      { field: 'description', label: '备注' },
    ],
    searchFields: ['code'],
    filters: [{ field: 'businessDate', label: '业务日期', type: 'dateRange' }],
    extraFields: ['createdOrgId'],
    formFields: [
      { name: 'businessDate', label: '业务日期', type: 'date', required: true },
      {
        name: 'description',
        label: '备注说明',
        type: 'textarea',
        colSpan: 2,
        placeholder: '输入单据备注',
      },
    ],
  };
}

export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
