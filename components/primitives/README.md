# Primitives（公共 UI 原语与格式化工具）

极薄、零重型依赖的公共原语，供 `components/erp/` 及业务页面直接复用。所有样式均使用宿主主题 CSS 变量（`bg-background`、`text-foreground`、`border-border`、`bg-primary`、`bg-muted` 等）。

## 包含模块

| 导出 | 用途 |
| --- | --- |
| `BillStatusBadge` | 单据状态徽章（默认识别 `BillStatus.*` 常见枚举，可通过 `statusMap` 扩展或覆写） |
| `formatMoney` / `formatDate` / `formatDateTime` / `formatFileSize` / `safeAdd` / `safeSub` / `safeMul` | 金额千分位与防浮点计算、日期时间格式化、文件体积格式化 |
| `ErrorBanner` | 统一呈现 `ExtAppSdkError`（展示 `code`、`message`、`traceId`、`diagnostics` 诊断明细与重试按钮） |
| `AuthGuard` / `useAuthCheck` | 基于 `sdk.auth.check` 的声明式与 Hook 权限门控 |
| `Modal` / `Drawer` | 轻量无外链依赖的弹窗与抽屉壳子（支持 ESC 与遮罩关闭、标题与页脚槽位） |
| `matchText` / `splitMatchSegments` / `HighlightText` | 基于 `pinyin-match` 的中英文与拼音全拼/首字母检索原语及安全高亮组件（异常时自动回退子串匹配） |

## 最小示例

```tsx
import {
  BillStatusBadge,
  ErrorBanner,
  AuthGuard,
  HighlightText,
  formatMoney,
  matchText,
} from './primitives';

<BillStatusBadge status="BillStatus.approving" />
<span>{formatMoney(12850.5, { currency: '¥' })}</span>
<ErrorBanner error={err} onRetry={reload} />
<AuthGuard sdk={sdk} resourceId="BillEntity" actionId="create">
  <button>新建单据</button>
</AuthGuard>
{/* 支持中文全拼与首字母匹配，例如 yfb -> 研发部 */}
{matchText('研发部', 'yfb').matched && <HighlightText text="研发部" query="yfb" />}
```
