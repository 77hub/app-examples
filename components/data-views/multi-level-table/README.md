# MultiLevelTable 多级表头报表 / 预算表

纯数据驱动的多级分组表头表格组件，适用于财务报表、部门预算执行表、月度/季度对比分析表、多维度经营台账等场景。

- **自动表头排版**：纯函数 `buildHeaderRows` 根据嵌套列树自动推导多行 `colSpan` / `rowSpan`、叶子列顺序与左侧冻结偏移量，支持任意嵌套深度。
- **吸顶多行表头 + 左侧冻结**：表头按层级吸顶，左侧冻结列横向滚动时自动叠加边缘阴影，底部支持吸底合计行（`summaryRow`）。
- **财务数字友好**：内置 `numeric` 与 `numberFormat`（千分位、小数位、前后缀、百分比放大、负数标红与等宽 `tabular-nums`）。
- **大行数自动虚拟化**：当数据超过 `virtualThreshold`（默认 `100` 行）时自动切换至 `@tanstack/react-virtual` 虚拟行滚动；小数据量直出 DOM，支持浏览器原生 `Ctrl+F` 检索。
- **Copy-and-Own**：零业务实体与环境耦合，直接复制 `multi-level-table/` 目录即可独立使用。

## 依赖安装

```sh
npm install @tanstack/react-virtual lucide-react
```

基线要求：React 18+、TypeScript（兼容 `strict` 与 `verbatimModuleSyntax`）、Tailwind CSS。

## Props 契约

### `MultiLevelTableProps<T>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `columns` | `ReadonlyArray<MultiLevelColumn<T>>` | 必填 | 嵌套多级列定义树 |
| `data` | `ReadonlyArray<T>` | 必填 | 行数据列表 |
| `rowKey` | `keyof T \| ((row: T, index: number) => string)` | 行索引 | 行唯一键 |
| `height` | `number \| string` | `520` | 表格滚动区域高度 |
| `rowHeight` | `number` | `38` | 数据行高（px） |
| `headerRowHeight` | `number` | `36` | 单层表头行高（px） |
| `virtualThreshold` | `number` | `100` | 启用虚拟滚动的行数阈值（`data.length > virtualThreshold` 时自动开启） |
| `overscan` | `number` | `10` | 虚拟滚动上下额外预渲染行数 |
| `summaryRow` | `Partial<Record<string, ReactNode>>` | - | 底部吸底合计行，按叶子列 `key` 映射 |
| `bordered` | `boolean` | `true` | 是否显示单元格网格边框 |
| `striped` | `boolean` | `true` | 是否启用斑马纹 |
| `loading` | `boolean` | `false` | 加载中遮罩 |
| `emptyText` | `string` | `'暂无数据'` | 空态提示文案 |
| `emptyRender` | `ReactNode` | - | 自定义空态节点 |
| `onRowClick` | `(row: T, index: number) => void` | - | 行点击回调 |
| `rowClassName` | `(row: T, index: number) => string \| undefined` | - | 动态行类名（如高亮小计行） |
| `className` | `string` | - | 外层容器扩展类名 |

### `MultiLevelColumn<T>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `key` | `string` | 必填 | 列唯一键；叶子列未提供 `render` 时默认读取 `row[key]` |
| `title` | `ReactNode` | 必填 | 表头内容 |
| `width` | `number` | `120` | 叶子列宽（px）；父分组宽度自动按子叶子列求和 |
| `align` | `'left' \| 'center' \| 'right'` | 分组居中、数值右对齐、普通左对齐 | 对齐方式 |
| `fixed` | `'left'` | - | 左侧冻结列（配置在左侧顶层列或顶层分组列上，子列自动继承） |
| `numeric` | `boolean` | `false` | 快捷数值格式：右对齐、千分位、保留 2 位小数、`tabular-nums` |
| `numberFormat` | `MultiLevelNumberFormatOptions` | - | 精细数值格式（`decimals` / `prefix` / `suffix` / `isPercent` / `negativeRed` / `emptyText`） |
| `ellipsis` | `boolean` | `true` | 超长文本单行省略 |
| `headerClassName` | `string` | - | 表头单元格扩展类名 |
| `cellClassName` | `string \| ((row: T, index: number) => string \| undefined)` | - | 数据单元格扩展类名 |
| `render` | `(row: T, index: number) => ReactNode` | - | 叶子列自定义渲染 |
| `children` | `ReadonlyArray<MultiLevelColumn<T>>` | - | 子列定义（非空则为多级分组表头） |

## 使用示例（部门年度预算执行表）

```tsx
import { useMemo } from 'react';
import {
  MultiLevelTable,
  formatMultiLevelNumber,
  type MultiLevelColumn,
} from './components/data-views/multi-level-table';

interface BudgetRow {
  id: string;
  deptCode: string;
  deptName: string;
  q1Budget: number;
  q1Actual: number;
  q1Variance: number;
  q2Budget: number;
  q2Actual: number;
  q2Variance: number;
  execRate: number;
}

const SAMPLE_DATA: BudgetRow[] = [
  {
    id: 'd-1',
    deptCode: '1001',
    deptName: '研发中心',
    q1Budget: 1200000,
    q1Actual: 1145000,
    q1Variance: 55000,
    q2Budget: 1350000,
    q2Actual: 1412000,
    q2Variance: -62000,
    execRate: 0.9988,
  },
  {
    id: 'd-2',
    deptCode: '1002',
    deptName: '市场营销部',
    q1Budget: 850000,
    q1Actual: 790000,
    q1Variance: 60000,
    q2Budget: 900000,
    q2Actual: 825000,
    q2Variance: 75000,
    execRate: 0.9229,
  },
];

export function BudgetReportDemo() {
  const columns = useMemo<MultiLevelColumn<BudgetRow>[]>(
    () => [
      {
        key: 'orgGroup',
        title: '责任中心',
        fixed: 'left',
        children: [
          { key: 'deptCode', title: '编码', width: 90 },
          { key: 'deptName', title: '部门名称', width: 150 },
        ],
      },
      {
        key: 'q1',
        title: '第一季度（元）',
        children: [
          { key: 'q1Budget', title: '预算额', width: 130, numeric: true },
          { key: 'q1Actual', title: '实际发生', width: 130, numeric: true },
          {
            key: 'q1Variance',
            title: '差异额',
            width: 120,
            numberFormat: { decimals: 2, negativeRed: true },
          },
        ],
      },
      {
        key: 'q2',
        title: '第二季度（元）',
        children: [
          { key: 'q2Budget', title: '预算额', width: 130, numeric: true },
          { key: 'q2Actual', title: '实际发生', width: 130, numeric: true },
          {
            key: 'q2Variance',
            title: '差异额',
            width: 120,
            numberFormat: { decimals: 2, negativeRed: true },
          },
        ],
      },
      {
        key: 'execRate',
        title: '累计执行率',
        width: 110,
        numberFormat: { decimals: 1, isPercent: true },
      },
    ],
    [],
  );

  const summaryRow = useMemo(() => {
    const sum = (field: keyof BudgetRow) =>
      SAMPLE_DATA.reduce((acc, row) => acc + Number(row[field]), 0);
    return {
      deptCode: '合计',
      q1Budget: formatMultiLevelNumber(sum('q1Budget')).text,
      q1Actual: formatMultiLevelNumber(sum('q1Actual')).text,
      q1Variance: formatMultiLevelNumber(sum('q1Variance')).text,
      q2Budget: formatMultiLevelNumber(sum('q2Budget')).text,
      q2Actual: formatMultiLevelNumber(sum('q2Actual')).text,
      q2Variance: formatMultiLevelNumber(sum('q2Variance')).text,
    };
  }, []);

  return (
    <MultiLevelTable
      columns={columns}
      data={SAMPLE_DATA}
      rowKey="id"
      height={460}
      summaryRow={summaryRow}
    />
  );
}
```
