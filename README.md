# 77hub ExtApp Examples & Copy-and-Own Components

面向企企 77hub 扩展应用（ExtApp）交付团队与 AI Coding Agent 的 **Copy-and-Own 自治业务组件库** 与 **真数据参考样板仓库**。

- **开箱即拷**：所有组件基于 `React 18 + TypeScript + Tailwind CSS + lucide-react + @77hub/app-sdk`，按需使用平台白名单轻量库（`@tanstack/react-virtual`、`@dnd-kit/core`、`pinyin-match`、`echarts`），直接复用宿主注入的 CSS 主题变量（自动适配浅色/深色与企业皮肤）。
- **完全自治**：每个 ERP 业务组件自带数据请求、状态机、错误展示与配套最小服务端函数模板（`fn/*.ts`），绝不写死任何具体租户、环境或业务实体名。
- **单一真相源**：SDK 与 JSF 类型声明不再在仓库根目录维护重复副本，直接由应用工程自身通过 [`qw`（@77hub/weave）](https://www.npmjs.com/package/@77hub/weave) 的 `qw app init` 同步的 `types/77hub-app-sdk.d.ts` 与 `functions/qiqi-modules.d.ts` 提供；服务端函数模板严格遵循 `asUser` 身份执行与 `RestResponse` 信封规范。

---

## 目录结构

```text
.
├── package.json                  # npm workspaces 根配置（提升公共依赖供 apps/* 直接复用 components/）
├── components/
│   ├── primitives/               # 极薄公共 UI 原语、格式化与拼音检索高亮工具
│   ├── erp/                      # 8 个自治 ERP 业务组件与查询 Hooks（含配套 JSF 模板）
│   └── data-views/               # 7 大通用数据视图与可视化组件
└── apps/
    └── erp-components-showcase/  # 完整真数据参考样板应用（含 qw 同步类型声明）
        ├── types/                # 77hub-app-sdk.d.ts（由 qw 同步）
        ├── functions/            # 配套 JSF 服务端函数与 qiqi-modules.d.ts
        └── src/pages/            # bills / virtual-grid / planning-views / analytics
```

> 平台开发规范、构建命令与安全边界由 [`qw`](https://www.npmjs.com/package/@77hub/weave) 工程模板中的 `AGENTS.md` 统一维护，本仓库不重复复制规范文档。

---

## 组件能力索引

### 1. 公共原语（`components/primitives/`）

| 组件 / 模块 | 依赖 | 说明 |
| --- | --- | --- |
| [BillStatusBadge](./components/primitives/BillStatusBadge.tsx) | 无 | 统一单据状态徽章（草稿 / 审批中 / 已生效 / 已驳回 / 已撤回 / 已关闭 / 已作废，支持自定义状态映射） |
| [format](./components/primitives/format.ts) | 无 | 防浮点误差金额计算与格式化 `formatMoney`、`formatDate`、`formatDateTime`、`formatFileSize` |
| [ErrorBanner](./components/primitives/ErrorBanner.tsx) | `lucide-react` | 统一展示 `ExtAppSdkError`（`code`、`message`、`traceId`、可选 `diagnostics` 诊断列表与重试按钮） |
| [AuthGuard](./components/primitives/AuthGuard.tsx) | `@77hub/app-sdk` | 基于 `sdk.auth.check` 的极简权限门控组件与 `useAuthCheck` Hook |
| [Overlay](./components/primitives/Overlay.tsx) | `lucide-react` | 轻量零外部依赖的 `Modal` 与 `Drawer` 壳子（ESC/遮罩关闭、标题与页脚槽位） |
| [searchMatch](./components/primitives/searchMatch.ts) | `pinyin-match`（可降级） | 封装 `matchText(text, query)` 与 `<HighlightText text query />`，支持普通子串、中文全拼及首字母匹配与安全高亮（异常或未启用时平滑回退子串匹配） |

### 2. 自治 ERP 业务组件（`components/erp/`，共 8 个）

| 组件目录 | 核心导出 | 能力说明 | 配套 JSF 模板 |
| --- | --- | --- | --- |
| [erp-queries](./components/erp/erp-queries/README.md) | `useOrgs`, `useDepartments`, `useUsers`, `useBillTypes`, `useActiveRecords`, `fetchActiveRecords`, `mergeFilters`, `resolveSelectedOptionId` | 基于平台 `sdk.directory.*` 与 `sdk.data.buildActiveFilter` 的极薄 React Hooks（业务单元职能/权限与模块启用、部门法人联动/子树/末级、人员含兼职与 FieldControl 脱敏、单据类型及有效档案/单据查询） | 无需 |
| [bill-list](./components/erp/bill-list/README.md) | `BillList`, `useBillList` | 基于 `sdk.data.findMany` + `sdk.data.describeEntity` 自动翻译字段名与枚举，内置状态页签、关键词防抖、参照筛选与服务端分页 | 无需 |
| [bill-form](./components/erp/bill-form/README.md) | `BillForm`, `SubTableEditor` | 主子表录入/编辑表单，支持参照选择、子表增删行与防浮点小计/总计、必填校验与脏状态保护 | [erpSaveBillDraft.ts](./components/erp/bill-form/fn/erpSaveBillDraft.ts) |
| [bill-action-bar](./components/erp/bill-action-bar/README.md) | `BillActionBar`, `useBillActions` | 仅传 `objectType` + `objectId`，动态拉取 `sdk.action.list` 渲染按钮，完整处理意见/退回节点、`BUSINESS_WARNING` 确认重试与签章/签名跳转 | 无需 |
| [approval-history](./components/erp/approval-history/README.md) | `ApprovalHistory`, `ApprovalHistoryLink`, `useApprovalHistory` | 双形态（区块内嵌 + 弹窗/抽屉链接），严格时间倒序、待办置顶、区分已通过/已驳回/已反审/待审批 | [erpApprovalHistory.ts](./components/erp/approval-history/fn/erpApprovalHistory.ts) |
| [bill-comments](./components/erp/bill-comments/README.md) | `BillComments`, `BillCommentsLink`, `useBillComments` | 双形态（区块内嵌 + 弹窗/抽屉链接），列表/回复/发表评论、防连点、失败保留输入、评论数实时同步 | [erpComments.ts](./components/erp/bill-comments/fn/erpComments.ts) |
| [bill-attachments](./components/erp/bill-attachments/README.md) | `BillAttachments`, `BillAttachmentsLink`, `useBillAttachments` | 双形态（区块内嵌 + 弹窗/抽屉链接），图片安全预览（`getBlobUrl`）、临时签名链接（`getUrls`）、下载与受控上传绑定 | [erpAttachments.ts](./components/erp/bill-attachments/fn/erpAttachments.ts) |
| [nav-drilldown](./components/erp/nav-drilldown/README.md) | `NavDrilldownLink`, `openBillRecord`, `openBillList`, `openErpReport`, `openAppPage`, `useExtAppRouteParams` | 类型安全穿透辅助函数与双向导航示范（含标准 ERP `qiqi.page.openExtApp` 带参跳入与页内参数解析） | 无需 |

### 3. 数据视图组件（`components/data-views/`，共 7 个）

| 组件目录 | 核心导出 | 白名单依赖 | 能力说明 |
| --- | --- | --- | --- |
| [virtual-table](./components/data-views/virtual-table/README.md) | `VirtualTable` | `@tanstack/react-virtual`, `lucide-react` | 定高 / 动态行高虚拟滚动表格，支持吸顶表头、左右固定列、行勾选、合计行与 `scrollToIndex`，顺滑承载万级明细 |
| [multi-level-table](./components/data-views/multi-level-table/README.md) | `MultiLevelTable`, `buildHeaderRows` | `@tanstack/react-virtual`, `lucide-react` | 任意深度嵌套多级表头（自动推导 `colSpan`/`rowSpan`）、左侧冻结列、数值千分位与百分比格式、吸底合计行与大数据量自动虚拟滚动 |
| [tree](./components/data-views/tree/README.md) | `Tree`, `TreeTable`, `buildTree`, `filterTreeByQuery` | `@tanstack/react-virtual`, `pinyin-match`, `lucide-react` | 万级虚拟化导航树与多列树形表格，支持中文全拼/首字母检索过滤与高亮、自动展开命中路径、父子联动多选半选、懒加载与吸底汇总行 |
| [kanban](./components/data-views/kanban/README.md) | `KanbanBoard` | `@dnd-kit/core`, `lucide-react` | 跨列拖拽分组看板，支持列头数量与金额汇总、WIP 上限提醒、点击穿透、乐观更新与失败自动回滚 |
| [calendar](./components/data-views/calendar/README.md) | `CalendarView` | `lucide-react` | 零重型日期库月/周/日三视图切换、跨天事件与超限「+N 更多」弹层、`onRangeChange` 区间懒加载与事件穿透 |
| [gantt](./components/data-views/gantt/README.md) | `GanttChart` | `lucide-react` | 左侧 WBS 层级树 + 右侧 SVG 时间轴（日/周/月/季缩放）、计划 vs 实际双条对比、里程碑、前置依赖连线箭头与 Pointer 拖拽调期安全回滚 |
| [echarts](./components/data-views/echarts/README.md) | `ChartCard`, `buildTrendLineOption`, `buildCategoryBarOption`, `buildDistributionPieOption`, `buildComboAxisOption` | `echarts`, `lucide-react` | 基于 `echarts/core` 严格按需注册，内置 4 套商务图表预设、自适应 `ResizeObserver`、加载/空/错误态及 `onItemClick` 穿透 |

---

## 快速拷贝与使用（Copy-and-Own）

### 步骤 1：初始化一个 ExtApp 工程并按需安装白名单依赖

```sh
qw app init my-workspace
cd my-workspace
npm install

# 按所拷贝的数据视图组件按需安装对应白名单依赖
npm install @tanstack/react-virtual @dnd-kit/core pinyin-match echarts lucide-react
```

### 步骤 2：拷贝所需组件到应用源码目录

```sh
# 1. 拷贝公共原语（必选）
cp -R <app-examples>/components/primitives src/components/primitives

# 2. 按需拷贝 ERP 业务组件与数据视图组件
mkdir -p src/components/erp src/components/data-views
cp -R <app-examples>/components/erp/bill-list src/components/erp/bill-list
cp -R <app-examples>/components/erp/bill-action-bar src/components/erp/bill-action-bar
cp -R <app-examples>/components/data-views/tree src/components/data-views/tree
```

### 步骤 3：拷贝配套服务端函数（如需）

将对应组件 `fn/*.ts` 拷贝至工程 `functions/` 目录，并在 `app.manifest.json` 的 `functions` 数组中注册（`fnName` 与组件 `fnName` 一致）：

```sh
cp src/components/erp/approval-history/fn/erpApprovalHistory.ts functions/erpApprovalHistory.ts
```

```json
{
  "functions": [
    {
      "fnName": "erpApprovalHistory",
      "entry": "functions/erpApprovalHistory.ts",
      "timeoutMs": 15000
    }
  ]
}
```

### 步骤 4：在页面中组合使用

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BillActionBar } from '../../components/erp/bill-action-bar';
import { ApprovalHistoryLink } from '../../components/erp/approval-history';
import { BillCommentsLink } from '../../components/erp/bill-comments';
import { BillAttachmentsLink } from '../../components/erp/bill-attachments';

export default function BillDetailHeader({
  sdk,
  objectType,
  objectId,
}: {
  sdk: ExtAppSdk;
  objectType: string;
  objectId: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <ApprovalHistoryLink sdk={sdk} objectType={objectType} objectId={objectId} variant="drawer" />
        <BillCommentsLink sdk={sdk} objectType={objectType} objectId={objectId} variant="modal" />
        <BillAttachmentsLink sdk={sdk} objectType={objectType} objectId={objectId} variant="modal" />
      </div>
      <BillActionBar sdk={sdk} objectType={objectType} objectId={objectId} />
    </div>
  );
}
```

### 步骤 5：本地类型校验与联调

```sh
npm run typecheck
qw app dev
```

---

## 本仓库样板应用运行与构建（npm workspaces）

本仓库通过根目录 `package.json`（`workspaces: ["apps/*"]`）统一管理依赖，使 `apps/*` 可直接引用根目录 `components/`（零重复副本）。在仓库根目录安装依赖后，即可对样板应用执行类型校验、预检与构建：

```sh
# 1. 在仓库根目录安装依赖（自动提升依赖并链接 apps/*/.bin）
npm install

# 2. 进入参考样板应用执行校验与构建
cd apps/erp-components-showcase
npm run typecheck
qw app check && qw app build
```
