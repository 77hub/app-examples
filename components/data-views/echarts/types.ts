import type { ReactNode } from 'react';
import type { ECElementEvent } from 'echarts/core';
import type { ChartOption } from './echarts-setup';

export type { ChartOption };

/**
 * 图表数据项点击事件载荷
 *
 * 业务侧可通过 `params.name` / `params.seriesName` / `params.data`（可挂载自定义穿透元数据）
 * 直接对接 `sdk.nav.openList` 或 `sdk.nav.openReport`。
 */
export interface ChartClickParams {
  /** 系列名称 */
  seriesName: string;
  /** 系列类型（如 'line' | 'bar' | 'pie'） */
  seriesType: string;
  /** 系列索引 */
  seriesIndex: number;
  /** 数据项名称（类目轴标签或饼图切片名称） */
  name: string;
  /** 数据项在系列中的索引 */
  dataIndex: number;
  /** 数据项数值 */
  value: unknown;
  /** 原始数据项对象（若传入扩展对象，可携带业务 ID/编码等穿透参数） */
  data: unknown;
  /** 数据项颜色 */
  color?: string;
  /** 原始 ECharts 点击事件 */
  rawEvent: ECElementEvent;
}

export interface ChartCardProps {
  /** 卡片主标题 */
  title?: ReactNode;
  /** 卡片副标题或口径说明 */
  subtitle?: ReactNode;
  /** 卡片右上角扩展操作槽位（如周期切换、导出按钮等） */
  extra?: ReactNode;
  /** ECharts 按需 Option；传入 null / undefined 时展示空态 */
  option: ChartOption | null | undefined;
  /** 图表画布高度，默认 320（px） */
  height?: number | string;
  /** 加载中状态 */
  loading?: boolean;
  /** 显式空态标志 */
  empty?: boolean;
  /** 空态提示文案，默认 '暂无图表数据' */
  emptyText?: string;
  /** 错误状态（字符串或 Error 对象） */
  error?: string | Error | null;
  /** 错误态下的重试回调；提供时展示重试按钮 */
  onRetry?: () => void;
  /** 图表元素点击回调，用于图表下钻与页面穿透 */
  onItemClick?: (params: ChartClickParams) => void;
  /** 传给 ECharts setOption 的 notMerge 选项，默认 true 避免切换数据时残留旧系列 */
  notMerge?: boolean;
  /** 外层卡片容器自定义 className */
  className?: string;
  /** 图表主体容器自定义 className */
  bodyClassName?: string;
}

/**
 * 通用图表数据点：支持纯数字、空值（断点）或带扩展穿透字段的对象
 */
export type ChartDataPoint =
  | number
  | null
  | {
      value: number | null;
      [key: string]: unknown;
    };

export interface TrendLineSeries {
  name: string;
  data: ReadonlyArray<ChartDataPoint>;
  color?: string;
  /** 是否平滑曲线，覆盖全局 smooth */
  smooth?: boolean;
  /** 是否开启面积渐变填充，覆盖全局 area */
  area?: boolean;
  /** 是否使用虚线（如同比/目标线） */
  dashed?: boolean;
}

export interface TrendLinePresetInput {
  /** 类目轴标签（如月份、日期） */
  categories: ReadonlyArray<string>;
  /** 一个或多个趋势系列 */
  series: ReadonlyArray<TrendLineSeries>;
  /** Tooltip 数值单位（如 '元'、'万元'、'%'） */
  unit?: string;
  /** Tooltip 保留小数位数 */
  decimals?: number;
  /** 默认是否平滑曲线，默认 true */
  smooth?: boolean;
  /** 默认是否面积填充，默认 false */
  area?: boolean;
  /** 纵轴刻度是否启用中文紧凑简写（万 / 亿），默认 true */
  compactAxis?: boolean;
  /** Y 轴名称 */
  yAxisName?: string;
  /** 是否展示图例；默认系列数 > 1 时显示 */
  showLegend?: boolean;
  /** 类目轴标签旋转角度（不传则在类目较多时自动处理防重叠） */
  labelRotate?: number;
  /** 自定义色板 */
  palette?: ReadonlyArray<string>;
}

export interface CategoryBarSeries {
  name: string;
  data: ReadonlyArray<ChartDataPoint>;
  color?: string;
  /** 堆叠分组名；相同 stack 值的系列会自动堆叠 */
  stack?: string;
}

export interface CategoryBarPresetInput {
  /** 分类标签 */
  categories: ReadonlyArray<string>;
  /** 一个或多个柱状系列 */
  series: ReadonlyArray<CategoryBarSeries>;
  /** 柱状方向：vertical（纵向柱图）或 horizontal（横向条形图），默认 'vertical' */
  orientation?: 'vertical' | 'horizontal';
  /** Tooltip 数值单位 */
  unit?: string;
  /** Tooltip 保留小数位数 */
  decimals?: number;
  /** 数值轴是否启用中文紧凑简写（万 / 亿），默认 true */
  compactAxis?: boolean;
  /** 数值轴名称 */
  axisName?: string;
  /** 是否在柱体末端展示数值标签，默认 false */
  showValueLabel?: boolean;
  /** 是否展示图例；默认系列数 > 1 时显示 */
  showLegend?: boolean;
  /** 类目轴标签旋转角度（仅 vertical 模式生效） */
  labelRotate?: number;
  /** 自定义色板 */
  palette?: ReadonlyArray<string>;
}

export interface DistributionPieItem {
  name: string;
  value: number;
  color?: string;
  /** 允许附加任意扩展元数据（如 categoryCode / deptId），点击事件中通过 params.data 原样透传 */
  [key: string]: unknown;
}

export interface DistributionPiePresetInput {
  /** 分布数据项 */
  items: ReadonlyArray<DistributionPieItem>;
  /** 系列名称，默认 '占比分布' */
  seriesName?: string;
  /** Tooltip 数值单位 */
  unit?: string;
  /** Tooltip 保留小数位数 */
  decimals?: number;
  /** 是否环形图，默认 true */
  donut?: boolean;
  /** 环形图中心主标题（如 '总计'） */
  centerTitle?: string;
  /** 环形图中心数值文案（如 '1,280 万'） */
  centerValue?: string;
  /** 图例位置，默认 'right' */
  legendPosition?: 'right' | 'bottom';
  /** 是否显示扇区外引导标签，默认 true */
  showLabel?: boolean;
  /** 自定义色板 */
  palette?: ReadonlyArray<string>;
}

export interface ComboAxisConfig {
  /** 轴名称 */
  name?: string;
  /** Tooltip 数值单位 */
  unit?: string;
  /** Tooltip 保留小数位数 */
  decimals?: number;
  /** 是否启用中文紧凑简写（万 / 亿），默认 true */
  compactAxis?: boolean;
  /** 轴最小值 */
  min?: number;
  /** 轴最大值 */
  max?: number;
}

export interface ComboAxisSeries {
  name: string;
  type: 'bar' | 'line';
  /** 绑定左轴（0）或右轴（1） */
  yAxisIndex: 0 | 1;
  data: ReadonlyArray<ChartDataPoint>;
  color?: string;
  /** 折线是否平滑，默认 true */
  smooth?: boolean;
  /** 柱状堆叠分组名 */
  stack?: string;
}

export interface ComboAxisPresetInput {
  /** 类目轴标签 */
  categories: ReadonlyArray<string>;
  /** 左侧 Y 轴配置（通常为金额/绝对值） */
  leftAxis?: ComboAxisConfig;
  /** 右侧 Y 轴配置（通常为单量/同比/完成率 %） */
  rightAxis?: ComboAxisConfig;
  /** 混合系列定义 */
  series: ReadonlyArray<ComboAxisSeries>;
  /** 是否展示图例，默认 true */
  showLegend?: boolean;
  /** 类目轴标签旋转角度 */
  labelRotate?: number;
  /** 自定义色板 */
  palette?: ReadonlyArray<string>;
}
