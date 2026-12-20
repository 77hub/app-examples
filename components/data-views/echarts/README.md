# ECharts 通用图表组件（按需引入版）

基于 `echarts/core` 严格按需注册的通用图表卡片容器与 ERP 经营图表预设库，零业务实体耦合，适合 Copy-and-Own。

## 依赖安装

```bash
npm install echarts lucide-react
```

基线要求：React 18+、TypeScript、Tailwind CSS、ECharts 5.x。

## 按需引入原则与体积对比

ExtApp 扩展应用存在 **5 MB 包体上限**，**严禁在任何业务代码中写 `import * as echarts from 'echarts'`**。

本目录通过 `echarts-setup.ts` 仅注册 `echarts/core`、`CanvasRenderer`、3 种常用图表（`LineChart`、`BarChart`、`PieChart`）与 5 个基础组件（`GridComponent`、`TooltipComponent`、`LegendComponent`、`TitleComponent`、`DatasetComponent`）：

| 引入方式 | Minified 体积（估算） | Gzip 体积（估算） | 说明 |
| --- | --- | --- | --- |
| `import * as echarts from 'echarts'`（禁止） | ~1,050 KB | ~350 KB | 包含地图、3D/关系图、SVG 渲染器及全部冷门组件 |
| `echarts/core` + 按需注册（本方案） | ~390 KB | ~130 KB | 节省约 **60%+** 体积，保留完整的折线/柱状/饼图/双轴能力 |

> 提示：项目内所有需要调用 `echarts` 实例的地方，请统一从本目录的 `echarts-setup.ts`（或 `index.ts`）导入，切勿直接从 `'echarts'` 根路径导入。

## `<ChartCard />` Props 契约

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `ReactNode` | - | 卡片主标题 |
| `subtitle` | `ReactNode` | - | 卡片副标题（口径/单位说明） |
| `extra` | `ReactNode` | - | 右上角操作槽位（周期切换、刷新/导出按钮等） |
| `option` | `ChartOption \| null \| undefined` | 必填 | 图表配置；为 `null`/`undefined` 时自动展示空态 |
| `height` | `number \| string` | `320` | 图表区域高度 |
| `loading` | `boolean` | `false` | 加载态遮罩 |
| `empty` | `boolean` | `false` | 显式空态标志 |
| `emptyText` | `string` | `'暂无图表数据'` | 空态提示文案 |
| `error` | `string \| Error \| null` | `null` | 错误态信息 |
| `onRetry` | `() => void` | - | 错误态重试按钮回调 |
| `onItemClick` | `(params: ChartClickParams) => void` | - | 数据项点击回调，用于图表下钻/穿透 |
| `notMerge` | `boolean` | `true` | `setOption` 是否清空旧配置，避免切换筛选时残留旧系列 |
| `className` | `string` | - | 外层卡片自定义类名 |
| `bodyClassName` | `string` | - | 图表画布外层自定义类名 |

### 容器自适应与生命周期保证

- 内置 `ResizeObserver` + `requestAnimationFrame` 防抖：侧边栏折叠、抽屉/弹窗展开、Grid 栅格缩放时自动重绘；容器宽高为 `0`（例如隐藏 Tab 内）时跳过 `resize`，不会缩成 `0x0` 白屏。
- 组件卸载时自动取消待执行帧、断开 `ResizeObserver` 并调用 `chart.dispose()`，杜绝内存泄漏。

## 4 套开箱即用预设（`presets.ts`）

所有预设内置统一的商务配色板（`ERP_CHART_PALETTE`）、千分位数值 Tooltip、坐标轴中文紧凑刻度（万/亿）与标签防重叠（`containLabel`、`hideOverlap`、`type: 'scroll'`、`confine: true`）。

| 生成函数 | 适用场景 | 关键能力 |
| --- | --- | --- |
| `buildTrendLineOption` | 趋势折线 / 面积图 | 单/多系列、面积渐变填充、虚线对比线（同比/目标） |
| `buildCategoryBarOption` | 分类柱图 / 横向条形图 | 支持 `orientation: 'horizontal'`（自动倒序让 Top 1 居顶）、堆叠、柱顶数值标签 |
| `buildDistributionPieOption` | 占比环形图 / 饼图 | 支持环心总计文字（`centerTitle`/`centerValue`）、右置/底置滚动图例、切片扩展字段透传 |
| `buildComboAxisOption` | 双轴柱折组合图 | 左轴（金额/绝对值）+ 右轴（单量/完成率 %）、独立单位 Tooltip、右轴自动隐藏重复网格线 |

### 快速使用示例

```tsx
import { useMemo } from 'react';
import {
  ChartCard,
  buildCategoryBarOption,
  buildComboAxisOption,
  buildDistributionPieOption,
  buildTrendLineOption,
} from './components/data-views/echarts';

export function ManagementChartsDemo() {
  const trendOption = useMemo(
    () =>
      buildTrendLineOption({
        categories: ['1月', '2月', '3月', '4月', '5月', '6月'],
        unit: '万元',
        decimals: 2,
        area: true,
        series: [
          { name: '本期金额', data: [120.5, 158.2, 146.8, 192.4, 210.0, 235.6] },
          { name: '去年同期', data: [98.0, 132.4, 128.5, 160.2, 175.8, 190.1], area: false, dashed: true },
        ],
      }),
    [],
  );

  const barOption = useMemo(
    () =>
      buildCategoryBarOption({
        categories: ['华东区', '华南区', '华北区', '西南区', '海外区'],
        orientation: 'horizontal',
        unit: '万元',
        showValueLabel: true,
        series: [{ name: '签单额', data: [480, 365, 290, 210, 145] }],
      }),
    [],
  );

  const pieOption = useMemo(
    () =>
      buildDistributionPieOption({
        unit: '万元',
        centerTitle: '总收入',
        centerValue: '1,490 万',
        items: [
          { name: '产品订阅', value: 680, categoryCode: 'SUB' },
          { name: '实施交付', value: 460, categoryCode: 'IMP' },
          { name: '运维服务', value: 240, categoryCode: 'OPS' },
          { name: '其他业务', value: 110, categoryCode: 'OTH' },
        ],
      }),
    [],
  );

  const comboOption = useMemo(
    () =>
      buildComboAxisOption({
        categories: ['Q1', 'Q2', 'Q3', 'Q4'],
        leftAxis: { name: '金额(万元)', unit: '万元', decimals: 1 },
        rightAxis: { name: '完成率(%)', unit: '%', decimals: 1, min: 0, max: 120, compactAxis: false },
        series: [
          { name: '实际完成', type: 'bar', yAxisIndex: 0, data: [320, 410, 485, 560] },
          { name: '达成率', type: 'line', yAxisIndex: 1, data: [84.2, 92.5, 97.0, 106.4] },
        ],
      }),
    [],
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard title="月度营收趋势" subtitle="单位：万元" option={trendOption} />
      <ChartCard title="大区业绩排名" option={barOption} />
      <ChartCard title="业务收入构成" option={pieOption} />
      <ChartCard title="季度达成趋势" option={comboOption} />
    </div>
  );
}
```

## 配合 `sdk.nav.openList` / `openReport` 实现图表点击穿透

每个数据点均支持传入带自定义业务字段的对象（如 `{ value: 480, deptId: 'D01', dateRange: ['2026-01-01', '2026-01-31'] }`），点击图表时 `<ChartCard />` 会通过 `onItemClick(params)` 将该对象原样透传到 `params.data`，可直接拼接标准筛选条件穿透到列表或报表：

```tsx
import { useMemo } from 'react';
import {
  ChartCard,
  buildCategoryBarOption,
  type ChartClickParams,
} from './components/data-views/echarts';

interface DeptDatum {
  value: number;
  deptId: string;
}

export function DrillDownBarExample({ sdk }: { sdk: any }) {
  const option = useMemo(
    () =>
      buildCategoryBarOption({
        categories: ['华东区', '华南区', '华北区'],
        unit: '万元',
        series: [
          {
            name: '回款金额',
            data: [
              { value: 480, deptId: 'dept-east' },
              { value: 365, deptId: 'dept-south' },
              { value: 290, deptId: 'dept-north' },
            ],
          },
        ],
      }),
    [],
  );

  const handleItemClick = (params: ChartClickParams) => {
    const datum = params.data as DeptDatum | undefined;
    if (!datum?.deptId) return;

    // 方式 1：穿透到单据列表（携带结构化筛选条件）
    sdk.nav.openList('YourEntityType', {
      autoload: true,
      criterias: [{ field: 'department.id', op: 'eq', value: datum.deptId }],
    });

    // 方式 2：穿透到标准报表
    // sdk.nav.openReport({
    //   groupId: 'your-report-group-id',
    //   definitionId: 'your-report-def-id',
    //   autoload: true,
    //   criterias: [{ field: 'department.id', op: 'eq', value: datum.deptId }],
    // });
  };

  return (
    <ChartCard
      title="大区回款分布（点击柱体下钻明细）"
      option={option}
      onItemClick={handleItemClick}
    />
  );
}
```

## 如何扩展新图表类型

当业务需要新增图表（例如漏斗图 `FunnelChart`、仪表盘 `GaugeChart` 或区域缩放 `DataZoomComponent`）时，仅需在 `echarts-setup.ts` 按需增量注册：

```ts
// 1. 在 echarts-setup.ts 引入对应图表/组件及其 Option 类型
import { FunnelChart, type FunnelSeriesOption } from 'echarts/charts';

// 2. 加入 echarts.use([...])
echarts.use([
  // ...已有注册项
  FunnelChart,
]);

// 3. 加入 ChartOption 的 ComposeOption 联合类型
export type ChartOption = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | PieSeriesOption
  | FunnelSeriesOption
  // ...已有组件 Option
>;
```

扩展后 `<ChartCard />` 无需任何修改即可直接渲染新图表，并继续保持最小打包体积。
