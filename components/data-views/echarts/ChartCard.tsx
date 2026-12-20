import { useEffect, useRef } from 'react';
import type { ECElementEvent, EChartsType } from 'echarts/core';
import { AlertCircle, BarChart3, Loader2, RotateCw } from 'lucide-react';
import { echarts } from './echarts-setup';
import type { ChartCardProps, ChartClickParams, ChartOption } from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function normalizeErrorMessage(error: string | Error | null | undefined): string | null {
  if (!error) return null;
  if (typeof error === 'string') return error;
  return error.message || '图表数据加载失败';
}

export function ChartCard({
  title,
  subtitle,
  extra,
  option,
  height = 320,
  loading = false,
  empty = false,
  emptyText = '暂无图表数据',
  error = null,
  onRetry,
  onItemClick,
  notMerge = true,
  className,
  bodyClassName,
}: ChartCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Keep latest callbacks / option in refs so chart init & ResizeObserver stay stable
  const onItemClickRef = useRef(onItemClick);
  onItemClickRef.current = onItemClick;

  const errorMessage = normalizeErrorMessage(error);
  const hasError = errorMessage !== null;
  const isEmpty = !hasError && (empty || !option);

  const latestRenderStateRef = useRef<{
    option: ChartOption | null | undefined;
    notMerge: boolean;
    shouldRender: boolean;
  }>({
    option,
    notMerge,
    shouldRender: !hasError && !isEmpty && Boolean(option),
  });
  latestRenderStateRef.current = {
    option,
    notMerge,
    shouldRender: !hasError && !isEmpty && Boolean(option),
  };

  // Lifecycle: lazy-init when container has positive dimensions, resize via ResizeObserver, dispose on unmount
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ensureChartInitialized = (): EChartsType | null => {
      if (chartRef.current && !chartRef.current.isDisposed()) {
        return chartRef.current;
      }
      if (el.clientWidth <= 0 || el.clientHeight <= 0) {
        return null;
      }

      const instance = echarts.init(el, undefined, { renderer: 'canvas' });
      instance.on('click', (event: ECElementEvent) => {
        const handler = onItemClickRef.current;
        if (!handler) return;
        const payload: ChartClickParams = {
          seriesName: event.seriesName ?? '',
          seriesType: event.seriesType ?? '',
          seriesIndex: typeof event.seriesIndex === 'number' ? event.seriesIndex : -1,
          name: event.name ?? '',
          dataIndex: typeof event.dataIndex === 'number' ? event.dataIndex : -1,
          value: event.value,
          data: event.data,
          color: typeof event.color === 'string' ? event.color : undefined,
          rawEvent: event,
        };
        handler(payload);
      });

      chartRef.current = instance;

      const state = latestRenderStateRef.current;
      if (state.shouldRender && state.option) {
        instance.setOption(state.option, { notMerge: state.notMerge });
      }
      return instance;
    };

    const scheduleResize = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (el.clientWidth <= 0 || el.clientHeight <= 0) {
          // Guard against hidden tabs / collapsed drawers shrinking canvas to 0x0
          return;
        }
        const instance = ensureChartInitialized();
        if (instance && !instance.isDisposed()) {
          instance.resize();
        }
      });
    };

    ensureChartInitialized();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { width, height: boxHeight } = entry.contentRect;
        if (width <= 0 || boxHeight <= 0) return;
        scheduleResize();
      });
      observer.observe(el);
    }

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      observer?.disconnect();
      if (chartRef.current && !chartRef.current.isDisposed()) {
        chartRef.current.dispose();
      }
      chartRef.current = null;
    };
  }, []);

  // Sync option / clear when data or status toggles
  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed()) return;

    if (hasError || isEmpty || !option) {
      instance.clear();
      return;
    }

    instance.setOption(option, { notMerge });
  }, [option, notMerge, hasError, isEmpty]);

  const hasHeader = Boolean(title || subtitle || extra);
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={cx(
        'flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0 flex-1">
            {title && (
              <div className="truncate text-sm font-semibold text-slate-800">{title}</div>
            )}
            {subtitle && (
              <div className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</div>
            )}
          </div>
          {extra && <div className="flex shrink-0 items-center gap-2">{extra}</div>}
        </div>
      )}

      <div
        className={cx('relative min-w-0 w-full px-3 py-3', bodyClassName)}
        style={{ height: resolvedHeight }}
      >
        {/* Always mounted so ResizeObserver and ECharts canvas survive loading/empty transitions */}
        <div
          ref={containerRef}
          aria-hidden={hasError || isEmpty}
          className="h-full w-full"
        />

        {/* Error Overlay */}
        {hasError && !loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white px-4 text-center">
            <AlertCircle className="h-8 w-8 stroke-[1.5] text-rose-500" />
            <div className="max-w-sm text-sm text-slate-600">{errorMessage}</div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCw className="h-3.5 w-3.5" />
                重新加载
              </button>
            )}
          </div>
        )}

        {/* Empty Overlay */}
        {isEmpty && !loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white px-4 text-center text-slate-400">
            <BarChart3 className="h-8 w-8 stroke-[1.5] text-slate-300" />
            <span className="text-sm">{emptyText}</span>
          </div>
        )}

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>加载中...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
