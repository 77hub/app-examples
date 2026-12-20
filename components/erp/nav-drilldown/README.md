# NavDrilldown（类型安全穿透与双向导航）

封装 `@77hub/app-sdk` 导航能力，提供 `<NavDrilldownLink />` 组件、四个类型安全穿透函数（`openBillRecord`、`openBillList`、`openErpReport`、`openAppPage`）以及 `useExtAppRouteParams` 路由参数订阅 Hook。

---

## 一、从 ExtApp 穿透到标准 ERP（单据 / 列表 / 报表 / 应用内页）

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import {
  NavDrilldownLink,
  openBillList,
  openBillRecord,
  openErpReport,
} from '../../components/erp/nav-drilldown';

// 1. 组件形态：点击打开标准单据详情
<NavDrilldownLink
  sdk={sdk}
  target={{ kind: 'record', entityType: objectType, id: billId, options: { mode: 'view' } }}
>
  查看标准单据
</NavDrilldownLink>

// 2. 函数形态：带结构化 criterias 打开标准 ERP 列表
await openBillList(
  objectType,
  {
    autoload: true,
    criterias: [
      { field: 'billStatus', op: 'in', value: ['BillStatus.approving', 'BillStatus.effective'] },
      { field: 'businessDate', op: 'between', value: ['2026-01-01', '2026-12-31'] },
    ],
  },
  sdk,
);

// 3. 函数形态：穿透打开标准 ERP 报表
await openErpReport(
  {
    groupId: reportGroupId,
    definitionId: reportDefId,
    autoload: true,
    criterias: [{ field: 'createdOrgId', op: 'eq', value: orgId }],
  },
  sdk,
);
```

---

## 二、双向示范：标准 ERP 表单按钮带参跳入 ExtApp 并在页内解析参数

### 1. 标准 ERP 表单/列表前端脚本（调用 `qiqi.page.openExtApp`）

在标准单据或列表的自定义按钮事件脚本中，通过 `qiqi.page.openExtApp` 传参打开目标扩展应用页面（`params` 用于传递对象上下文，`query` 用于传递标量查询参数）：

```ts
// 标准 ERP 前端扩展脚本（按钮点击事件）
const recordId = qiqi.form?.getValue?.('id');
const objectType = qiqi.form?.getEntityName?.() || '';

qiqi.page.openExtApp({
  appCode: 'bill-cockpit',          // 目标扩展应用的 appCode（3~49 位小写字母/数字/短横线）
  pageCode: 'detail-workspace',     // 目标页面编码（省略则打开默认首页）
  params: {
    objectType,
    objectId: recordId,
    from: 'erp-form-button',
  },
  query: {
    tab: 'approval',
  },
});
```

> **无菜单挂靠页与抽屉/弹窗回传闭环**：若页面仅由表单按钮按需拉起，可在 `app.manifest.json` 设置 `"menu": { "hidden": true }`，并在调用 `qiqi.page.openExtApp({ appCode, pageCode, mode: 'drawer' | 'dialog', width, params })` 时 `await` 返回值；ExtApp 页内根据 `sdk.context.mountMode` 切换紧凑抬头与底部操作栏，点击确认调用 `await sdk.ui.close(result)` 将结果回传表单（参考 `apps/erp-components-showcase/src/pages/supplier-insight/`）。

### 2. ExtApp 页内解析与响应参数变更

使用 `useExtAppRouteParams` 同时读取首屏 `context.routeParams` 并监听 `sdk.context.onContextChange`（当用户从另一张 ERP 单据再次点击按钮复用已打开的 ExtApp 页签时，页面会自动切换至新单据）：

```tsx
import type { ExtAppSdk } from '@77hub/app-sdk';
import {
  NavDrilldownLink,
  readRouteStringParam,
  useExtAppRouteParams,
} from '../../components/erp/nav-drilldown';

export default function DetailWorkspacePage({ sdk }: { sdk: ExtAppSdk }) {
  const { params, ready } = useExtAppRouteParams(sdk);
  const objectType = readRouteStringParam(params, 'objectType');
  const objectId = readRouteStringParam(params, 'objectId');

  if (!ready) return null;
  if (!objectType || !objectId) {
    return <div className="p-4 text-xs text-muted-foreground">未传入目标单据参数</div>;
  }

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">
          当前单据：{objectType} / {objectId}
        </span>
        <NavDrilldownLink
          sdk={sdk}
          variant="button"
          target={{ kind: 'record', entityType: objectType, id: objectId }}
        >
          返回原单
        </NavDrilldownLink>
      </div>
    </div>
  );
}
```
