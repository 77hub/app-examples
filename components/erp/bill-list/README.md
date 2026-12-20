# BillList（自治单据列表）

基于 `sdk.data.findMany` + `sdk.data.describeEntity` 的通用单据列表组件：

- **实体无关**：通过 `entity` 属性驱动，不写死任何具体单据实体名。
- **元数据自动翻译**：自动调用 `sdk.data.describeEntity(entity)` 翻译列标题与枚举值标签（`format: 'enum' | 'status'`）。
- **结构化筛选与防抖**：支持状态页签、关键词防抖搜索、文本/枚举下拉/日期/日期区间及 `sdk.picker.selectRecords` 参照筛选，全部构造为结构化 `ExtAppFilterNode`。
- **服务端分页与竞态保护**：内置序列号去重、加载态、空态与 `ErrorBanner` 错误重试。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillList } from '../../components/erp/bill-list';

export function MyBillListPage({ sdk, entity }: { sdk: ExtAppSdk; entity: string }) {
  return (
    <BillList
      sdk={sdk}
      entity={entity}
      statusField="billStatus"
      statusTabs={[
        { value: 'ALL', label: '全部' },
        { value: 'BillStatus.draft', label: '草稿' },
        { value: 'BillStatus.approving', label: '审批中' },
        { value: 'BillStatus.effective', label: '已生效' },
      ]}
      searchFields={['code', 'description']}
      filters={[
        { field: 'businessDate', type: 'dateRange', label: '业务日期' },
        { field: 'vendorId', type: 'picker', entityType: 'Vendor', label: '供应商' },
      ]}
      columns={[
        { field: 'code', sortable: true },
        { field: 'billStatus', format: 'status' },
        { field: 'businessDate', format: 'date', sortable: true },
        { field: 'amount', format: 'money', currency: '¥', align: 'right', sortable: true },
      ]}
      defaultSorts={[{ field: 'createdTime', desc: true }]}
      onRowClick={(row) => console.log('open detail', row.id)}
    />
  );
}
```
