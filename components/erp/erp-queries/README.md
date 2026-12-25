# ERP Queries（基于 `sdk.directory.*` 与 `sdk.data.buildActiveFilter` 的轻量 React Hooks）

面向表单下拉、组织 → 部门 → 人员级联联动、单据类型与通用有效数据列表的极薄 React Hooks 封装（零额外第三方依赖、仅依赖 `@77hub/app-sdk`）。

- **目录查询直连平台 `sdk.directory.*`**：面向全体登录用户开放，自动遵循多组织授权范围、业务模块启用状态（含超管）与字段级权限脱敏。
- **有效条件直连平台 `sdk.data.buildActiveFilter`**：基于 `describeEntity`（SDK 内置会话级缓存与并发去重）自动兼容全部标准档案、标准单据与租户自定义对象 `Cs*`。
- **与宿主原生参照（`sdk.picker.selectRecords`）的分工**：客户、供应商、存货、项目、科目等数据量可能超过 200 条上限或需跨组织管控的选值场景，请优先使用 `sdk.picker.selectRecords`。

---

## 一、快速上手：组织 → 部门 → 人员三级联动 + 单据类型

```tsx
import { useEffect, useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import {
  resolveSelectedOptionId,
  useBillTypes,
  useDepartments,
  useOrgs,
  useUsers,
} from '../../components/erp/erp-queries';

export function OrgDeptUserCascade({
  sdk,
  currentOrgId,
  bizDate,
}: {
  sdk: ExtAppSdk;
  currentOrgId: string;
  bizDate?: string;
}) {
  const [orgId, setOrgId] = useState(currentOrgId);
  const [deptId, setDeptId] = useState('');
  const [userId, setUserId] = useState('');

  // 1. 仅查启用、非虚拟、具备「采购组织」职能且当前用户有权新建 PurOrder（含采购模块已启用）的业务单元
  const orgs = useOrgs({
    sdk,
    roles: ['PurchaseOrg'],
    authCheck: { objectType: 'PurOrder', actionId: 'add' },
    bizDate,
    ensureSelectedId: orgId,
  });

  // 防止原生 <select> 因初始值不在选项集内出现视觉与 state 脱节
  useEffect(() => {
    if (!orgs.loading && orgs.items.length > 0) {
      setOrgId((prev) => resolveSelectedOptionId(orgs.items, prev || currentOrgId));
    }
  }, [orgs.loading, orgs.items, currentOrgId]);

  const activeOrg = orgs.items.find((o) => o.id === orgId);

  // 2. 按所选组织查部门（服务端自动完成 orgId → ownerLegalEntityOrgId 法人换算，兼容跨法人部门分配）
  const depts = useDepartments({
    sdk,
    orgId,
    legalEntityOrgId: activeOrg?.ownerLegalEntityOrgId,
    bizDate,
    enabled: Boolean(orgId),
  });

  // 3. 按部门查人员（默认含兼职、过滤系统账号与离职停用；可选 extraFields 受 FieldControl 脱敏）
  const users = useUsers({
    sdk,
    orgId,
    legalEntityOrgId: activeOrg?.ownerLegalEntityOrgId,
    departmentId: deptId || undefined,
    includeSubDepartments: false,
    includePartTime: true,
    bizUserOnly: true,
    bizDate,
    enabled: Boolean(orgId),
  });

  // 4. 按组织拉取当前用户有权新建的 PurOrder 单据类型及已启用业务类型
  const billTypes = useBillTypes('PurOrder', {
    sdk,
    authActionId: 'add',
    orgId,
    enabled: Boolean(orgId),
  });

  return (
    <div className="grid grid-cols-3 gap-3">
      <select
        value={orgId}
        onChange={(e) => {
          setOrgId(e.target.value);
          setDeptId('');
          setUserId('');
        }}
      >
        {orgs.items.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>

      <select
        value={deptId}
        onChange={(e) => {
          setDeptId(e.target.value);
          setUserId('');
        }}
      >
        <option value="">全部部门</option>
        {depts.items.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>

      <select value={userId} onChange={(e) => setUserId(e.target.value)}>
        <option value="">请选择人员（可用单据类型：{billTypes.items.length}）</option>
        {users.items.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
            {u.isMainJob === false ? '（兼职）' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
```

---

## 二、通用有效档案 / 单据过滤（基于 `sdk.data.buildActiveFilter`）

无需手写 `isDisabled` / `disabledTime` / `billStatus` 判断，可直接调用 `sdk.data.buildActiveFilter` 或使用 `useActiveRecords` / `fetchActiveRecords`：

```ts
import { mergeFilters } from '../../components/erp/erp-queries';

const activeFilter = await sdk.data.buildActiveFilter('Vendor', {
  bizDate: ctx.bizDate,
});

const res = await sdk.data.findMany('Vendor', {
  fields: ['id', 'code', 'name'],
  filter: mergeFilters(activeFilter, { field: 'name', op: 'like', value: '%企企%' }),
  limit: 50,
});
```

---

## 三、核心导出速查

| 导出 | 底层平台能力 | 适用场景 |
| --- | --- | --- |
| `useOrgs` | `sdk.directory.listOrgs` | 业务单元下拉（支持 `roles`、`authCheck`、`bizDate`、`extraFields`、`ensureSelectedId`） |
| `useDepartments` | `sdk.directory.listDepartments` | 按组织/法人查部门（支持 `parentDepartmentId` 子树、`leafOnly`、`extraFields`） |
| `useUsers` | `sdk.directory.listUsers` | 按组织/部门查人员（兼容兼职、子部门展开、过滤系统号与非业务人员、`extraFields` 脱敏） |
| `useBillTypes` | `sdk.directory.listBillTypes` | 单据类型与业务类型联动（支持 `authActionId` + `orgId` 权限与模块启用过滤） |
| `useActiveRecords` / `fetchActiveRecords` | `sdk.data.buildActiveFilter` + `sdk.data.findMany` | 任意标准档案/单据与自定义对象 `Cs*` 的有效数据查询（支持关键词、末级、子树与 `ensureSelectedId`） |
| `mergeFilters` / `buildKeywordFilter` / `buildSubtreeFilter` / `resolveSelectedOptionId` | 纯工具函数 | 过滤树组合与原生 `<select>` 受控值防脱节 |
