# Tree 导航树 & TreeTable 树形表格

基于平铺节点数组（`{ id, parentId, hasChildren?, ... }`）与 `@tanstack/react-virtual` 的纯数据驱动树形视图套件，包含左侧导航树 `<Tree />`、多列树形数据表 `<TreeTable />` 与纯函数工具集 `tree-utils`。

- **万级节点流畅滚动**：`<Tree />` 与 `<TreeTable />` 均只渲染可视窗口内的展开行，支持上万级组织/科目/BOM/WBS 树无卡顿交互。
- **开箱即用的树交互**：
  - `<Tree />` 支持搜索过滤（基于 `components/primitives/searchMatch` + `pinyin-match`，支持普通子串、中文全拼与拼音首字母匹配，如 `yfb` 命中「研发部」，自动展开命中祖先路径并高亮命中字符）、单选 / 多选（父子联动勾选与 `indeterminate` 半选）、懒加载子节点（`onLoadChildren`）。
  - `<TreeTable />` 首列自动承载层级缩进与展开折叠，支持内置/受控拼音搜索过滤与高亮（`searchable` / `searchQuery`）、左侧固定列、数值右对齐千分位格式化、懒加载与底部吸底汇总行。
- **健壮的纯函数内核**：`buildTree` 内置 `O(N)` 环路防护，脏数据不会导致死循环；`flattenVisibleTree` 采用显式栈迭代遍历，无深层级栈溢出风险。
- **Copy-and-Own**：零业务实体与环境耦合，直接拷贝 `tree/` 目录即可复用。

## 依赖安装

```sh
npm install @tanstack/react-virtual lucide-react pinyin-match
```

> 拼音检索原语位于 `components/primitives/searchMatch.ts`，若运行环境未启用或降级，会自动平滑回退为大小写不敏感普通子串匹配。

基线要求：React 18+、TypeScript（兼容 `strict` 与 `verbatimModuleSyntax`）、Tailwind CSS。

## 核心数据契约

### `FlatTreeNode`

```ts
export interface FlatTreeNode {
  id: string;
  parentId?: string | null;
  label?: string;
  hasChildren?: boolean;
  disabled?: boolean;
}
```

### 纯函数导出（`tree-utils.ts`）

- `buildTree(nodes)`：平铺数组建树，返回 `{ roots, nodeMap, parentMap, expandableIds }`。
- `flattenVisibleTree(roots, expandedIds, visibleIds?)`：按展开集合拍平为可见行数组（含 `depth`、`hasChildren`、`isExpanded`、`isLeaf`）。
- `filterTreeByQuery(tree, query, getSearchText)`：搜索过滤并计算命中节点、可见节点与自动展开祖先路径。
- `computeCheckVisualMap(roots, checkedSet, checkStrictly?)`：推导复选框 `checked` / `indeterminate` / `unchecked` 展示态。
- `toggleTreeNodeCheck(targetId, shouldCheck, tree, checkedSet, checkStrictly?)`：执行父子联动（或严格独立）勾选切换。

## 用法示例

### 1. `<Tree />` 左侧导航树（搜索高亮 + 多选联动 + 懒加载）

```tsx
import { useCallback, useState } from 'react';
import { Tree, type FlatTreeNode } from './components/data-views/tree';

interface OrgNode extends FlatTreeNode {
  code: string;
  headcount: number;
}

const INITIAL_NODES: OrgNode[] = [
  { id: 'root', parentId: null, label: '集团总部', code: 'ORG-00', headcount: 1280 },
  { id: 'rd', parentId: 'root', label: '研发中心', code: 'ORG-01', headcount: 520 },
  { id: 'rd-fe', parentId: 'rd', label: '前端平台部', code: 'ORG-01-01', headcount: 110 },
  { id: 'rd-be', parentId: 'rd', label: '基础架构部', code: 'ORG-01-02', headcount: 180 },
  {
    id: 'sales',
    parentId: 'root',
    label: '营销中心（点击懒加载）',
    code: 'ORG-02',
    headcount: 420,
    hasChildren: true,
  },
];

export function OrgNavTreeDemo() {
  const [nodes, setNodes] = useState<OrgNode[]>(INITIAL_NODES);
  const [checkedIds, setCheckedIds] = useState<string[]>(['rd-fe']);

  const handleLoadChildren = useCallback(async (parent: OrgNode) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (parent.id === 'sales') {
      setNodes((prev) => [
        ...prev,
        { id: 'sales-east', parentId: 'sales', label: '华东大区', code: 'ORG-02-01', headcount: 190 },
        { id: 'sales-south', parentId: 'sales', label: '华南大区', code: 'ORG-02-02', headcount: 230 },
      ]);
    }
  }, []);

  return (
    <Tree
      nodes={nodes}
      height={420}
      defaultExpandedIds={['root', 'rd']}
      selectionMode="multiple"
      checkedIds={checkedIds}
      onCheckedIdsChange={(ids) => setCheckedIds(ids)}
      onLoadChildren={handleLoadChildren}
      searchPlaceholder="搜索组织名称或编码..."
      getSearchText={(node) => `${node.label ?? ''} ${node.code}`}
      renderExtra={(node) => (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 tabular-nums">
          {node.headcount}
        </span>
      )}
    />
  );
}
```

### 2. `<TreeTable />` 树形表格（科目余额表 / WBS 预算分解）

```tsx
import { useMemo } from 'react';
import {
  TreeTable,
  type FlatTreeNode,
  type TreeTableColumn,
} from './components/data-views/tree';

interface AccountBalanceNode extends FlatTreeNode {
  code: string;
  name: string;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
}

const ACCOUNT_NODES: AccountBalanceNode[] = [
  {
    id: '1000',
    parentId: null,
    code: '1000',
    name: '资产类合计',
    openingBalance: 9800000,
    periodDebit: 3200000,
    periodCredit: 2150000,
    closingBalance: 10850000,
  },
  {
    id: '1001',
    parentId: '1000',
    code: '1001',
    name: '货币资金',
    openingBalance: 4500000,
    periodDebit: 1800000,
    periodCredit: 1200000,
    closingBalance: 5100000,
  },
  {
    id: '100101',
    parentId: '1001',
    code: '100101',
    name: '银行存款 - 基本户',
    openingBalance: 4100000,
    periodDebit: 1650000,
    periodCredit: 1100000,
    closingBalance: 4650000,
  },
  {
    id: '1002',
    parentId: '1000',
    code: '1002',
    name: '应收账款',
    openingBalance: 5300000,
    periodDebit: 1400000,
    periodCredit: 950000,
    closingBalance: 5750000,
  },
];

export function AccountBalanceTreeTableDemo() {
  const columns = useMemo<TreeTableColumn<AccountBalanceNode>[]>(
    () => [
      {
        key: 'name',
        title: '科目名称',
        width: 280,
        fixed: 'left',
        render: (node) => (
          <span className="font-medium text-slate-800">
            <span className="mr-1.5 font-mono text-xs text-slate-400">{node.code}</span>
            {node.name}
          </span>
        ),
      },
      { key: 'openingBalance', title: '期初余额', width: 150, numeric: true },
      { key: 'periodDebit', title: '本期借方', width: 150, numeric: true },
      { key: 'periodCredit', title: '本期贷方', width: 150, numeric: true },
      { key: 'closingBalance', title: '期末余额', width: 150, numeric: true },
    ],
    [],
  );

  return (
    <TreeTable
      nodes={ACCOUNT_NODES}
      columns={columns}
      height={460}
      defaultExpandAll
      summaryRow={{
        name: '总计',
        openingBalance: '9,800,000.00',
        periodDebit: '3,200,000.00',
        periodCredit: '2,150,000.00',
        closingBalance: '10,850,000.00',
      }}
    />
  );
}
```
