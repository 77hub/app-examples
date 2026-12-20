# BillForm（通用主子表录入/编辑表单）

面向 ERP 单据草稿录入与编辑的通用主子表组件：

- **主表配置化**：支持 `text`、`textarea`、`number`、`date`、`select`、`picker`（调用 `sdk.picker.selectRecords`）。
- **子表行编辑**：支持动态增删行（自动维护 `editFlag: 'add' | 'update' | 'delete'`）、参照选择、防浮点误差的小计与底部总计。
- **表单治理**：内置必填与范围校验、`sdk.lifecycle.setDirty` 未保存离开保护、以及 `ErrorBanner` 服务端诊断展示。
- **配套 JSF 模板**：附带 [fn/erpSaveBillDraft.ts](./fn/erpSaveBillDraft.ts)，演示 `asUser` `create/update`、动态查 `BillType`、以及将日期字符串转为毫秒时间戳。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillForm } from '../../components/erp/bill-form';

export function MyBillEditor({ sdk, entity }: { sdk: ExtAppSdk; entity: string }) {
  return (
    <BillForm
      sdk={sdk}
      entity={entity}
      fnName="erpSaveBillDraft"
      fields={[
        { name: 'businessDate', label: '业务日期', type: 'date', required: true },
        { name: 'vendorId', label: '往来单位', type: 'picker', pickerEntity: 'Vendor', required: true },
        { name: 'description', label: '备注', type: 'textarea', colSpan: 2 },
      ]}
      subTable={{
        fieldName: 'items',
        title: '单据明细',
        minRows: 1,
        qtyField: 'qty',
        priceField: 'price',
        subtotalField: 'amount',
        currency: '¥',
        columns: [
          { name: 'productId', label: '标的/存货', type: 'picker', pickerEntity: 'Product', required: true },
          { name: 'qty', label: '数量', type: 'number', required: true, min: 0.01 },
          { name: 'price', label: '含税单价', type: 'number', required: true, min: 0 },
          { name: 'amount', label: '小计', type: 'readonly' },
        ],
      }}
      onSuccess={(res) => console.log('saved draft id:', res.id)}
    />
  );
}
```
