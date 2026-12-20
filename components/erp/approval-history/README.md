# ApprovalHistory（双形态自治审批历史）

提供**区块内嵌**与**弹窗/抽屉链接**双形态导出，严格按**待办置顶 + 时间倒序**渲染单据审批流转记录，清晰区分已通过、已驳回、已反审/撤回与待审批。

## 配套服务端函数

将 [fn/erpApprovalHistory.ts](./fn/erpApprovalHistory.ts) 拷贝至工程 `functions/erpApprovalHistory.ts`，并在 `app.manifest.json` 注册同名函数 `erpApprovalHistory`（查询 `UserTask` / `UserTaskEvent`，并批量反查 `User` 姓名补齐展示）。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { ApprovalHistory, ApprovalHistoryLink } from '../../components/erp/approval-history';

// 1. 区块内嵌形态（详情页独立区块）
<ApprovalHistory sdk={sdk} objectType={objectType} objectId={objectId} />

// 2. 链接/按钮弹窗形态（表头工具栏或卡片角标，支持 variant="drawer" | "modal"）
<ApprovalHistoryLink
  sdk={sdk}
  objectType={objectType}
  objectId={objectId}
  label="审批记录"
  variant="drawer"
/>
```
