import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts';
import type { TooltipComponentOption } from 'echarts/components';
import type { ChartOption } from './echarts-setup';
import type {
  CategoryBarPresetInput,
  ComboAxisConfig,
  ComboAxisPresetInput,
  DistributionPiePresetInput,
  TrendLinePresetInput,
} from './types';

/** 统一商务配色板（高辨识度、低视觉疲劳） */
export const ERP_CHART_PALETTE: ReadonlyArray<string> = [
  '#2563EB', // Royal Blue
  '#0EA5E9', // Sky
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#8B5CF6', // Violet
  '#EC4899', // Rose
  '#14B8A6', // Teal
  '#64748B', // Slate
];

const TEXT_PRIMARY = '#1E293B';
const TEXT_MUTED = '#64748B';
const AXIS_LINE_COLOR = '#E2E8F0';
const SPLIT_LINE_COLOR = '#F1F5F9';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hexToRgba(color: string, alpha: number): string {
  const normalized = color.trim();
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(normalized);
  if (!match) return normalized;
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * 格式化千分位数值（用于 Tooltip 与标签展示）
 */
export function formatChartNumber(
  value: unknown,
  options?: { unit?: string; decimals?: number },
): string {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (value === null || value === undefined || value === '' || Number.isNaN(numeric)) {
    return '-';
  }
  const formatted =
    options?.decimals !== undefined
      ? numeric.toLocaleString('zh-CN', {
          minimumFractionDigits: options.decimals,
          maximumFractionDigits: options.decimals,
        })
      : numeric.toLocaleString('zh-CN', { maximumFractionDigits: 2 });

  if (!options?.unit) return formatted;
  const separator = options.unit === '%' ? '' : ' ';
  return `${formatted}${separator}${options.unit}`;
}

/**
 * 坐标轴紧凑刻度格式化（如 120000 -> 12万，150000000 -> 1.5亿）
 */
export function formatAxisTick(value: number, compact = true, unit?: string): string {
  if (!Number.isFinite(value)) return '';
  if (!compact) {
    return unit === '%' ? `${value.toLocaleString('zh-CN')}%` : value.toLocaleString('zh-CN');
  }
  const abs = Math.abs(value);
  let text: string;
  if (abs >= 1e8) {
    text = `${(value / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  } else if (abs >= 1e4) {
    text = `${(value / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  } else {
    text = value.toLocaleString('zh-CN');
  }
  return unit === '%' ? `${text}%` : text;
}

interface TooltipItemLike {
  axisValueLabel?: string;
  name?: string;
  seriesName?: string;
  seriesIndex?: number;
  value?: unknown;
  marker?: string;
  percent?: number;
}

function normalizeTooltipItems(params: unknown): TooltipItemLike[] {
  if (Array.isArray(params)) {
    return params as TooltipItemLike[];
  }
  if (params && typeof params === 'object') {
    return [params as TooltipItemLike];
  }
  return [];
}

function buildAxisTooltipHtml(
  params: unknown,
  resolveUnit: (seriesIndex: number) => { unit?: string; decimals?: number },
): string {
  const items = normalizeTooltipItems(params);
  if (items.length === 0) return '';

  const header = escapeHtml(items[0].axisValueLabel ?? items[0].name ?? '');
  const rows = items
    .map((item) => {
      const idx = typeof item.seriesIndex === 'number' ? item.seriesIndex : 0;
      const fmt = resolveUnit(idx);
      const valText = formatChartNumber(item.value, fmt);
      const marker = item.marker ?? '';
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:4px;font-size:12px;line-height:18px;">
        <span style="display:inline-flex;align-items:center;color:${TEXT_MUTED};">${marker}${escapeHtml(item.seriesName ?? '')}</span>
        <span style="font-weight:600;color:${TEXT_PRIMARY};font-variant-numeric:tabular-nums;">${escapeHtml(valText)}</span>
      </div>`;
    })
    .join('');

  return `<div style="min-width:140px;">
    <div style="font-size:12px;font-weight:600;color:${TEXT_PRIMARY};margin-bottom:4px;">${header}</div>
    ${rows}
  </div>`;
}

const BASE_TOOLTIP_STYLE: TooltipComponentOption = {
  backgroundColor: '#FFFFFF',
  borderColor: AXIS_LINE_COLOR,
  borderWidth: 1,
  padding: [10, 12],
  textStyle: { color: TEXT_PRIMARY, fontSize: 12 },
  extraCssText: 'box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); border-radius: 6px;',
  confine: true,
};

function resolveCategoryRotate(
  categories: ReadonlyArray<string>,
  labelRotate?: number,
): number {
  if (labelRotate !== undefined) return labelRotate;
  return categories.length > 14 ? 30 : 0;
}

/**
 * 1. 趋势折线 / 面积图预设
 */
export function buildTrendLineOption(input: TrendLinePresetInput): ChartOption {
  const {
    categories,
    series,
    unit,
    decimals,
    smooth = true,
    area = false,
    compactAxis = true,
    yAxisName,
    showLegend = series.length > 1,
    labelRotate,
    palette = ERP_CHART_PALETTE,
  } = input;

  const lineSeries: LineSeriesOption[] = series.map((item, idx) => {
    const color = item.color ?? palette[idx % palette.length];
    const useArea = item.area ?? area;
    return {
      name: item.name,
      type: 'line',
      smooth: item.smooth ?? smooth,
      showSymbol: categories.length <= 15,
      symbol: 'circle',
      symbolSize: 6,
      data: [...item.data] as LineSeriesOption['data'],
      itemStyle: { color },
      lineStyle: {
        width: 2,
        color,
        type: item.dashed ? 'dashed' : 'solid',
      },
      areaStyle: useArea
        ? {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: hexToRgba(color, 0.22) },
                { offset: 1, color: hexToRgba(color, 0.02) },
              ],
            },
          }
        : undefined,
      emphasis: { focus: 'series' },
    };
  });

  return {
    color: [...palette],
    tooltip: {
      ...BASE_TOOLTIP_STYLE,
      trigger: 'axis',
      axisPointer: {
        type: 'line',
        lineStyle: { color: '#CBD5E1', type: 'dashed' },
      },
      formatter: (params) => buildAxisTooltipHtml(params, () => ({ unit, decimals })),
    },
    legend: showLegend
      ? {
          type: 'scroll',
          top: 0,
          left: 0,
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 3,
          textStyle: { color: TEXT_MUTED, fontSize: 12 },
        }
      : { show: false },
    grid: {
      top: showLegend ? 40 : yAxisName ? 32 : 16,
      right: 16,
      bottom: 8,
      left: 8,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: [...categories],
      axisLine: { lineStyle: { color: AXIS_LINE_COLOR } },
      axisTick: { show: false },
      axisLabel: {
        color: TEXT_MUTED,
        fontSize: 11,
        hideOverlap: true,
        rotate: resolveCategoryRotate(categories, labelRotate),
        width: 96,
        overflow: 'truncate',
      },
    },
    yAxis: {
      type: 'value',
      name: yAxisName,
      nameTextStyle: { color: TEXT_MUTED, fontSize: 11, align: 'left' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: SPLIT_LINE_COLOR } },
      axisLabel: {
        color: TEXT_MUTED,
        fontSize: 11,
        formatter: (value: number) => formatAxisTick(value, compactAxis, unit),
      },
    },
    series: lineSeries,
  };
}

/**
 * 2. 分类柱状 / 横向条形图预设
 */
export function buildCategoryBarOption(input: CategoryBarPresetInput): ChartOption {
  const {
    categories,
    series,
    orientation = 'vertical',
    unit,
    decimals,
    compactAxis = true,
    axisName,
    showValueLabel = false,
    showLegend = series.length > 1,
    labelRotate,
    palette = ERP_CHART_PALETTE,
  } = input;

  const isHorizontal = orientation === 'horizontal';

  const barSeries: BarSeriesOption[] = series.map((item, idx) => {
    const color = item.color ?? palette[idx % palette.length];
    const borderRadius = item.stack
      ? 0
      : isHorizontal
        ? [0, 4, 4, 0]
        : [4, 4, 0, 0];

    return {
      name: item.name,
      type: 'bar',
      stack: item.stack,
      barMaxWidth: isHorizontal ? 22 : 36,
      data: [...item.data] as BarSeriesOption['data'],
      itemStyle: { color, borderRadius },
      label: showValueLabel
        ? {
            show: true,
            position: isHorizontal ? 'right' : 'top',
            color: TEXT_MUTED,
            fontSize: 11,
            formatter: (params) => formatChartNumber(params.value, { decimals }),
          }
        : undefined,
      emphasis: { focus: 'series' },
    };
  });

  const categoryAxis = {
    type: 'category' as const,
    data: [...categories],
    inverse: isHorizontal,
    axisLine: { lineStyle: { color: AXIS_LINE_COLOR } },
    axisTick: { show: false },
    axisLabel: {
      color: TEXT_MUTED,
      fontSize: 11,
      hideOverlap: true,
      rotate: isHorizontal ? 0 : resolveCategoryRotate(categories, labelRotate),
      width: isHorizontal ? 104 : 96,
      overflow: 'truncate' as const,
    },
  };

  const valueAxis = {
    type: 'value' as const,
    name: axisName,
    nameTextStyle: { color: TEXT_MUTED, fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: SPLIT_LINE_COLOR } },
    axisLabel: {
      color: TEXT_MUTED,
      fontSize: 11,
      hideOverlap: true,
      formatter: (value: number) => formatAxisTick(value, compactAxis, unit),
    },
  };

  return {
    color: [...palette],
    tooltip: {
      ...BASE_TOOLTIP_STYLE,
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(148, 163, 184, 0.12)' } },
      formatter: (params) => buildAxisTooltipHtml(params, () => ({ unit, decimals })),
    },
    legend: showLegend
      ? {
          type: 'scroll',
          top: 0,
          left: 0,
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: TEXT_MUTED, fontSize: 12 },
        }
      : { show: false },
    grid: {
      top: showLegend ? 40 : axisName && !isHorizontal ? 32 : 16,
      right: showValueLabel && isHorizontal ? 48 : 16,
      bottom: 8,
      left: 8,
      containLabel: true,
    },
    xAxis: isHorizontal ? valueAxis : categoryAxis,
    yAxis: isHorizontal ? categoryAxis : valueAxis,
    series: barSeries,
  };
}

/**
 * 3. 占比环形图 / 饼图预设
 */
export function buildDistributionPieOption(input: DistributionPiePresetInput): ChartOption {
  const {
    items,
    seriesName = '占比分布',
    unit,
    decimals,
    donut = true,
    centerTitle,
    centerValue,
    legendPosition = 'right',
    showLabel = true,
    palette = ERP_CHART_PALETTE,
  } = input;

  const isRightLegend = legendPosition === 'right';
  const pieCenter: [string, string] = isRightLegend ? ['36%', '50%'] : ['50%', '44%'];

  const pieData = items.map((item, idx) => ({
    ...item,
    itemStyle: {
      color: item.color ?? palette[idx % palette.length],
    },
  }));

  const pieSeries: PieSeriesOption = {
    name: seriesName,
    type: 'pie',
    radius: donut ? ['52%', '74%'] : '70%',
    center: pieCenter,
    avoidLabelOverlap: true,
    itemStyle: {
      borderColor: '#FFFFFF',
      borderWidth: 2,
      borderRadius: 4,
    },
    label: showLabel
      ? {
          show: true,
          color: TEXT_MUTED,
          fontSize: 11,
          width: 96,
          overflow: 'truncate',
          formatter: '{b} {d}%',
        }
      : { show: false },
    labelLine: showLabel
      ? {
          length: 10,
          length2: 8,
          lineStyle: { color: '#CBD5E1' },
        }
      : { show: false },
    emphasis: {
      scale: true,
      scaleSize: 4,
    },
    data: pieData,
  };

  const hasCenterText = donut && Boolean(centerTitle || centerValue);

  return {
    color: [...palette],
    title: hasCenterText
      ? {
          text: centerValue ?? '',
          subtext: centerTitle ?? '',
          left: isRightLegend ? '35.5%' : '49.5%',
          top: isRightLegend ? '41%' : '36%',
          textAlign: 'center',
          itemGap: 4,
          textStyle: {
            fontSize: 18,
            fontWeight: 600,
            color: TEXT_PRIMARY,
          },
          subtextStyle: {
            fontSize: 12,
            color: TEXT_MUTED,
          },
        }
      : undefined,
    tooltip: {
      ...BASE_TOOLTIP_STYLE,
      trigger: 'item',
      formatter: (params) => {
        const item = normalizeTooltipItems(params)[0];
        if (!item) return '';
        const valText = formatChartNumber(item.value, { unit, decimals });
        const pct = typeof item.percent === 'number' ? `${item.percent}%` : '-';
        return `<div style="min-width:130px;">
          <div style="display:flex;align-items:center;font-size:12px;font-weight:600;color:${TEXT_PRIMARY};margin-bottom:4px;">
            ${item.marker ?? ''}${escapeHtml(item.name ?? '')}
          </div>
          <div style="display:flex;justify-content:space-between;gap:14px;font-size:12px;color:${TEXT_MUTED};">
            <span>数值</span>
            <strong style="color:${TEXT_PRIMARY};font-variant-numeric:tabular-nums;">${escapeHtml(valText)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;gap:14px;font-size:12px;color:${TEXT_MUTED};margin-top:2px;">
            <span>占比</span>
            <strong style="color:${TEXT_PRIMARY};font-variant-numeric:tabular-nums;">${escapeHtml(pct)}</strong>
          </div>
        </div>`;
      },
    },
    legend: isRightLegend
      ? {
          type: 'scroll',
          orient: 'vertical',
          right: 4,
          top: 'middle',
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          itemGap: 10,
          textStyle: {
            color: TEXT_MUTED,
            fontSize: 12,
            width: 112,
            overflow: 'truncate',
          },
        }
      : {
          type: 'scroll',
          orient: 'horizontal',
          bottom: 0,
          left: 'center',
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { color: TEXT_MUTED, fontSize: 12 },
        },
    series: [pieSeries],
  };
}

function buildComboYAxis(config: ComboAxisConfig | undefined, isRight: boolean) {
  const compact = config?.compactAxis ?? true;
  return {
    type: 'value' as const,
    name: config?.name,
    min: config?.min,
    max: config?.max,
    nameTextStyle: {
      color: TEXT_MUTED,
      fontSize: 11,
      align: isRight ? ('right' as const) : ('left' as const),
    },
    axisLine: { show: false },
    axisTick: { show: false },
    // 仅左轴保留网格线，避免双轴网格线互相错位干扰视觉
    splitLine: isRight ? { show: false } : { lineStyle: { color: SPLIT_LINE_COLOR } },
    axisLabel: {
      color: TEXT_MUTED,
      fontSize: 11,
      formatter: (value: number) => formatAxisTick(value, compact, config?.unit),
    },
  };
}

/**
 * 4. 双轴柱折组合图预设（如：左轴金额 + 右轴单量 / 完成率）
 */
export function buildComboAxisOption(input: ComboAxisPresetInput): ChartOption {
  const {
    categories,
    leftAxis,
    rightAxis,
    series,
    showLegend = true,
    labelRotate,
    palette = ERP_CHART_PALETTE,
  } = input;

  const comboSeries: Array<BarSeriesOption | LineSeriesOption> = series.map((item, idx) => {
    const color = item.color ?? palette[idx % palette.length];
    if (item.type === 'bar') {
      const barItem: BarSeriesOption = {
        name: item.name,
        type: 'bar',
        yAxisIndex: item.yAxisIndex,
        stack: item.stack,
        barMaxWidth: 32,
        data: [...item.data] as BarSeriesOption['data'],
        itemStyle: {
          color,
          borderRadius: item.stack ? 0 : [4, 4, 0, 0],
        },
        emphasis: { focus: 'series' },
      };
      return barItem;
    }

    const lineItem: LineSeriesOption = {
      name: item.name,
      type: 'line',
      yAxisIndex: item.yAxisIndex,
      smooth: item.smooth ?? true,
      symbol: 'circle',
      symbolSize: 6,
      data: [...item.data] as LineSeriesOption['data'],
      itemStyle: { color },
      lineStyle: { width: 2, color },
      emphasis: { focus: 'series' },
    };
    return lineItem;
  });

  return {
    color: [...palette],
    tooltip: {
      ...BASE_TOOLTIP_STYLE,
      trigger: 'axis',
      axisPointer: { type: 'cross', crossStyle: { color: '#CBD5E1' } },
      formatter: (params) =>
        buildAxisTooltipHtml(params, (seriesIndex) => {
          const bound = series[seriesIndex];
          const axisCfg = bound?.yAxisIndex === 1 ? rightAxis : leftAxis;
          return { unit: axisCfg?.unit, decimals: axisCfg?.decimals };
        }),
    },
    legend: showLegend
      ? {
          type: 'scroll',
          top: 0,
          left: 0,
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: TEXT_MUTED, fontSize: 12 },
        }
      : { show: false },
    grid: {
      top: showLegend ? 44 : leftAxis?.name || rightAxis?.name ? 36 : 16,
      right: 12,
      bottom: 8,
      left: 12,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: [...categories],
      axisLine: { lineStyle: { color: AXIS_LINE_COLOR } },
      axisTick: { show: false },
      axisLabel: {
        color: TEXT_MUTED,
        fontSize: 11,
        hideOverlap: true,
        rotate: resolveCategoryRotate(categories, labelRotate),
        width: 96,
        overflow: 'truncate',
      },
    },
    yAxis: [buildComboYAxis(leftAxis, false), buildComboYAxis(rightAxis, true)],
    series: comboSeries,
  };
}
