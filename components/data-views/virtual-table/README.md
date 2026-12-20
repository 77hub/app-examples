# VirtualTable 虚拟滚动数据表

基于 `@tanstack/react-virtual`（`useVirtualizer`）的纯数据驱动虚拟滚动表格组件，专为万级数据（1,000 ~ 50,000+ 行）高密度明细展示设计。

- **TanStack Virtual 引擎**：支持高性能定高模式与可选动态行高测量（`estimateRowHeight` + `measureElement`），并通过 `ref` 暴露 `scrollToIndex` / `scrollToOffset`。
- **零业务实体耦合**：不绑定任何 ERP 实体、租户或环境，直接拷贝整个 `virtual-table/` 目录即可在任意扩展应用中使用（Copy-and-Own）。
- **单滚动容器架构**：表头吸顶、左右固定列、虚拟表体与底部合计行共享同一个滚动容器，天然同步横向滚动，无 JS 滚动同步延迟。

## 依赖安装

需要安装 `@tanstack/react-virtual` 与标准图标库 `lucide-react`：

```sh
npm install @tanstack/react-virtual lucide-react
```

基线要求：React 18+、TypeScript（兼容 `strict` 与 `verbatimModuleSyntax`）、Tailwind CSS。

## Props 契约

### `VirtualTableProps<T>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `columns` | `ReadonlyArray<VirtualTableColumn<T>>` | 必填 | 声明式列定义（支持左/右固定列、对齐与自定义渲染） |
| `data` | `ReadonlyArray<T>` | 必填 | 行数据数组（支持 1,000 ~ 50,000+ 行） |
| `rowKey` | `keyof T \| ((row: T, index: number) => string)` | 行索引 | 行唯一键；开启 `selectable` 或动态行高时强烈建议显式指定 |
| `height` | `number \| string` | `480` | 滚动视口高度（不含底部状态条） |
| `rowHeight` | `number` | `40` | 单行固定高度（px）；未开启动态行高时作为精确行高 |
| `estimateRowHeight` | `number \| ((index: number, row: T) => number)` | - | 动态行高预估值或预估函数；传入后自动启用 `measureElement` 动态行高测量 |
| `dynamicRowHeight` | `boolean` | 传入 `estimateRowHeight` 时为 `true`，否则 `false` | 显式控制是否启用动态行高测量 |
| `headerHeight` | `number` | `40` | 表头高度（px） |
| `overscan` | `number` | `10` | 视口上下额外预渲染行数 |
| `loading` | `boolean` | `false` | 加载中遮罩（保留已有数据避免闪烁） |
| `emptyText` | `string` | `'暂无数据'` | 空态文案 |
| `emptyRender` | `ReactNode` | - | 自定义空态节点 |
| `summaryRow` | `Partial<Record<string, ReactNode>>` | - | 底部吸底合计行，按列 `key` 映射到对应单元格 |
| `selectable` | `boolean` | `false` | 是否开启左侧固定勾选列与全选/半选 |
| `selectedRowKeys` | `ReadonlyArray<string>` | - | 受控选中行 key；省略时组件内部管理非受控状态 |
| `onSelectionChange` | `(keys: string[], rows: T[]) => void` | - | 选中行变化回调 |
| `onRowClick` | `(row: T, index: number) => void` | - | 行点击回调（点击勾选框不会误触发） |
| `showStatusBar` | `boolean` | `true` | 是否显示底部状态条（总行数 / 已选行数 / 清空选择） |
| `statusBarExtra` | `ReactNode` | - | 底部状态条右侧扩展插槽 |
| `className` | `string` | - | 外层容器扩展类名 |

### `VirtualTableHandle`（通过 `ref` 暴露）

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `scrollToIndex` | `(index: number, options?: VirtualTableScrollToOptions) => void` | 滚动至指定行索引（自动裁剪至合法范围） |
| `scrollToOffset` | `(offset: number, options?: VirtualTableScrollToOptions) => void` | 滚动至指定纵向像素偏移 |

### `VirtualTableColumn<T>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `key` | `string` | 必填 | 列唯一键；未传 `render` 时自动读取 `row[key]` |
| `title` | `ReactNode` | 必填 | 表头内容 |
| `width` | `number` | `140` | 列宽（px） |
| `align` | `'left' \| 'center' \| 'right'` | `'left'` | 对齐方式（金额、数量类建议 `'right'`） |
| `fixed` | `'left' \| 'right'` | - | 固定到左侧或右侧，横向滚动时自动显示边缘阴影 |
| `ellipsis` | `boolean` | `true` | 单行超出省略；动态行高场景中需要换行展示的列请设为 `false` |
| `render` | `(row: T, index: number) => ReactNode` | - | 自定义单元格渲染 |

## 使用示例

### 1. 标准定高虚拟表 + `scrollToIndex` 定位

```tsx
import { useMemo, useRef, useState } from 'react';
import {
  VirtualTable,
  type VirtualTableColumn,
  type VirtualTableHandle,
} from './components/data-views/virtual-table';

interface LedgerRow {
  id: string;
  code: string;
  name: string;
  department: string;
  amount: number;
  status: 'approved' | 'pending';
  date: string;
}

const formatAmount = (val: number) =>
  val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function LedgerDetailDemo({ rows, loading }: { rows: LedgerRow[]; loading: boolean }) {
  const tableRef = useRef<VirtualTableHandle>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const columns = useMemo<VirtualTableColumn<LedgerRow>[]>(
    () => [
      { key: 'code', title: '单据编号', width: 150, fixed: 'left' },
      { key: 'name', title: '摘要名称', width: 220 },
      { key: 'department', title: '归属部门', width: 140 },
      { key: 'date', title: '业务日期', width: 120, align: 'center' },
      {
        key: 'amount',
        title: '金额（元）',
        width: 150,
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatAmount(row.amount)}</span>,
      },
      {
        key: 'status',
        title: '状态',
        width: 100,
        align: 'center',
        fixed: 'right',
        render: (row) => (
          <span
            className={
              row.status === 'approved'
                ? 'rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700'
                : 'rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700'
            }
          >
            {row.status === 'approved' ? '已生效' : '待处理'}
          </span>
        ),
      },
    ],
    [],
  );

  const totalAmount = useMemo(
    () => rows.reduce((sum, item) => sum + item.amount, 0),
    [rows],
  );

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => tableRef.current?.scrollToIndex(0, { align: 'start' })}
          className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
        >
          回到顶部
        </button>
        <button
          type="button"
          onClick={() => tableRef.current?.scrollToIndex(500, { align: 'center' })}
          className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
        >
          定位到第 501 行
        </button>
      </div>

      <VirtualTable
        ref={tableRef}
        columns={columns}
        data={rows}
        rowKey="id"
        height={520}
        loading={loading}
        selectable
        selectedRowKeys={selectedKeys}
        onSelectionChange={(keys) => setSelectedKeys(keys)}
        onRowClick={(row) => {
          console.log('row clicked:', row.id);
        }}
        summaryRow={{
          code: '合计',
          amount: <span className="tabular-nums">{formatAmount(totalAmount)}</span>,
        }}
      />
    </div>
  );
}
```

### 2. 动态行高模式（多行摘要自动测量）

```tsx
<VirtualTable
  columns={[
    { key: 'code', title: '编号', width: 120, fixed: 'left' },
    { key: 'remark', title: '多行备注', width: 320, ellipsis: false },
    { key: 'amount', title: '金额', width: 140, align: 'right' },
  ]}
  data={rows}
  rowKey="id"
  height={480}
  estimateRowHeight={(_index, row) => (row.remark.length > 40 ? 68 : 40)}
  overscan={8}
/>
```

## 性能注意事项

1. **稳定列引用**：请使用 `useMemo` 或模块级常量定义 `columns`，避免父组件状态变化时重复计算固定列偏移量。
2. **显式 `rowKey`**：开启 `selectable`、动态行高或数据筛选/排序时，务必提供稳定的 `rowKey`，`@tanstack/react-virtual` 会按 `getItemKey` 缓存测量高度。
3. **优先定高模式**：默认定高模式（`rowHeight={40}`）无每行 `ResizeObserver` 开销；仅在确有多行换列需求时开启 `estimateRowHeight`（并将对应列 `ellipsis: false`）。
4. **控制自定义渲染开销**：`render` 函数会在滚动时高频执行，避免在 `render` 内新建 `Intl.NumberFormat` 实例或执行重计算。
