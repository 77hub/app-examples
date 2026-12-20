# BillActionBar（完全自治单据审批操作栏）

仅需传入 `objectType` 与 `objectId`，组件自动完成以下闭环：

1. 调用 `sdk.action.list(objectType, objectId, { includeWorkflowPolicy: true, includeOptionalBackNodes: true })` 动态渲染可用按钮（不硬编码状态与按钮映射）。
2. 自动弹出审批意见 / 退回节点（`optionalBackNodes` + `skipReapproval`）确认框，遵循 `workflowPolicy.approvalCommentsRequired`。
3. 遇到 PreDo `BUSINESS_WARNING` 时提取 `err.details.diagnostics` 列表展示，用户二次确认后以 `ignoreWarning: true` 重试，且**不复用旧 `idempotencyKey`**。
4. 遇到 `interactiveBlockReason`（`ESIGN_REQUIRED` 电子签章 / `AUTOGRAPH_REQUIRED` 手写签名）时渲染「去原单签章/签名审批」按钮，点击调用 `sdk.nav.openRecord(objectType, objectId)`。
5. 自动同步 `expectedDataVersion` 防脏审批，执行成功后自动刷新动作栏并回调 `onSuccess`。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillActionBar } from '../../components/erp/bill-action-bar';

export function DetailToolbar({
  sdk,
  objectType,
  objectId,
  onReload,
}: {
  sdk: ExtAppSdk;
  objectType: string;
  objectId: string;
  onReload: () => void;
}) {
  return (
    <BillActionBar
      sdk={sdk}
      objectType={objectType}
      objectId={objectId}
      onSuccess={() => onReload()}
    />
  );
}
```
