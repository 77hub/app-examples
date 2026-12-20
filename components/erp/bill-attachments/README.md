# BillAttachments（双形态自治单据附件）

提供**区块内嵌**与**弹窗/抽屉链接**双形态导出，完整覆盖查询、图片安全预览、PDF/文件临时签名链接、安全下载与受控上传绑定。

## 安全与 CSP 说明

- **图片内嵌预览**：ExtApp 沙箱 CSP 限定 `img-src data: blob:`，组件对图片自动调用 `sdk.file.getBlobUrl(fileId)` 并在关闭/卸载时自动 `revoke()` 释放内存。
- **PDF / 非图片文件**：调用 `sdk.file.getUrls([fileId])` 获取临时签名访问链接（可复制或新窗口打开），下载统一走 `sdk.file.download(fileId, { fileName })`。
- **受控上传**：先调用 `sdk.file.upload(file)`（平台硬上限 20 MB）拿到上传句柄，再交由服务端函数绑定为 `Attachment` 记录。

## 配套服务端函数

将 [fn/erpAttachments.ts](./fn/erpAttachments.ts) 拷贝至工程 `functions/erpAttachments.ts`，并在 `app.manifest.json` 注册同名函数 `erpAttachments`（支持 `action: 'list' | 'bind' | 'delete'`）。

## 使用示例

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillAttachments, BillAttachmentsLink } from '../../components/erp/bill-attachments';

// 1. 区块内嵌形态
<BillAttachments
  sdk={sdk}
  objectType={objectType}
  objectId={objectId}
  accept="image/*,.pdf,.xlsx,.docx"
  maxSizeMb={10}
/>

// 2. 链接弹窗形态（上传后自动同步附件数）
<BillAttachmentsLink
  sdk={sdk}
  objectType={objectType}
  objectId={objectId}
  label="附件"
  variant="modal"
/>
```
