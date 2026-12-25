# erp-components-showcase

面向 77hub ExtApp 的纯真数据参考样板应用（`1.0.6`），完整复用仓库根目录下的 Copy-and-Own 自治组件：

- `components/primitives/`：状态徽章、金额/日期格式化、错误条、权限门控、轻量弹窗与抽屉、基于 `pinyin-match` 的拼音检索高亮原语
- `components/erp/`（8 个）：`erp-queries`（`useOrgs` / `useDepartments` / `useUsers` / `useBillTypes` / `useActiveRecords`）、`BillList`、`BillForm`、`BillActionBar`、`ApprovalHistory` / `ApprovalHistoryLink`、`BillComments` / `BillCommentsLink`、`BillAttachments` / `BillAttachmentsLink`、`NavDrilldownLink` 与 4 个配套 JSF 服务端函数
- `components/data-views/`（7 个）：`VirtualTable`、`MultiLevelTable`、`Tree` + `TreeTable`、`KanbanBoard`、`CalendarView`、`GanttChart`、`ChartCard` + 4 套按需 `echarts/core` 预设

## 页面清单

| pageCode | 标题 | 核心能力 |
| --- | --- | --- |
| `bills` | 单据业务组件 | 实体切换（默认 `PurOrder` / `ArContract` / 自定义实体）、`BillList` 真数据列表、行内 Link 弹窗形态、详情侧边抽屉区块内嵌形态（`BillActionBar` / `ApprovalHistory` / `BillComments` / `BillAttachments`）、`BillForm` 新建草稿 |
| `virtual-grid` | 表格与树形视图 | 顶部三 Tab 切换真数据 `VirtualTable`（1x/20x 压测、左右固定列与合计）、`MultiLevelTable`（组织 × 往来方多级表头聚合报表）与 `Tree` + `TreeTable`（基于 `sdk.directory.listOrgs` / `listDepartments` / `listUsers` 渲染组织与部门架构树、汇总单据量、点击联动成员预览并支持拼音全拼/首字母检索高亮） |
| `planning-views` | 看板与排期视图 | 顶部三 Tab 切换真数据 `KanbanBoard`（按单据状态分栏汇总金额）、`CalendarView`（月/周/日视图展示单据日程）与 `GanttChart`（按组织分阶段的 WBS 甘特图），点击穿透单据详情，拖拽接入安全回滚演示 |
| `analytics` | 经营图表与穿透 | 聚合真实单据渲染 4 套 ECharts 预设（趋势折线、分类柱状、占比环形、双轴组合），点击图表元素通过 `openBillList` 携带结构化 `criterias` 穿透 |
| `supplier-insight` | 供应商采购透视（无菜单挂靠页，`menu: { hidden: true }`） | 供标准 `PurOrder` 表单以 `mode: 'drawer' \| 'dialog'` 拉起，自适应 `sdk.context.mountMode`，聚合真实 `PurOrder` KPI、ECharts 趋势与最近单据穿透，底部通过 `sdk.ui.close(result)` 回传摘要 |

## 本地校验与构建

本仓库根目录启用 npm workspaces，请在仓库根目录安装依赖后再进入本应用校验与构建：

```sh
# 在仓库根目录安装依赖（自动提升并链接 .bin）
npm install

# 进入本应用执行类型校验、预检与构建
cd apps/erp-components-showcase
npm run typecheck
qw app check
qw app build
```

## 本地联调与发布

```sh
# 本地三层 Dev Shell 联调
qw app dev

# 上传草稿版本并在非生产环境激活
qw app publish --activate

# 可选：同步扩展应用菜单
qw app sync-menu
```
