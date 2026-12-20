# BillComments（双形态自治单据评论）

提供**区块内嵌**与**弹窗/抽屉链接**双形态导出，支持查看单据评论、回复评论、发表新评论（内置防连点、失败保留用户输入、字数统计与快捷键提交），并实时同步外部评论数。

## 配套服务端函数

将 [fn/erpComments.ts](./fn/erpComments.ts) 拷贝至工程 `functions/erpComments.ts`，并在 `app.manifest.json` 注册同名函数 `erpComments`（单函数支持 `action: 'list' | 'create'`，读写 `Comment` 并批量反查发表人姓名）。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillComments, BillCommentsLink } from '../../components/erp/bill-comments';

// 1. 区块内嵌形态
<BillComments sdk={sdk} objectType={objectType} objectId={objectId} />

// 2. 链接弹窗形态（自动同步最新评论数）
<BillCommentsLink
  sdk={sdk}
  objectType={objectType}
  objectId={objectId}
  label="评论"
  variant="modal"
/>
```
