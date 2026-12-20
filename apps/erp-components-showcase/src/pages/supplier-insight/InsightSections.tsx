import React from 'react';
import { Building2, ExternalLink, RefreshCw, Search } from 'lucide-react';
import {
  BillStatusBadge,
  formatDate,
  formatMoney,
} from '../../../../../components/primitives';
import type { InsightRange, SupplierInsightMetrics } from './insight-helpers';

export interface InsightHeaderProps {
  displayName: string;
  sourceCode: string;
  isOverlayMode: boolean;
  range: InsightRange;
  hasSupplier: boolean;
  loading: boolean;
  onRangeChange: (next: InsightRange) => void;
  onPickSupplier: () => void;
  onRefresh: () => void;
}

export const InsightHeader: React.FC<InsightHeaderProps> = ({
  displayName,
  sourceCode,
  isOverlayMode,
  range,
  hasSupplier,
  loading,
  onRangeChange,
  onPickSupplier,
  onRefresh,
}) => (
  <header className="shrink-0 border-b border-border bg-card px-5 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Building2 className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-foreground">
              {isOverlayMode ? displayName : `供应商采购透视 · ${displayName}`}
            </h1>
            {sourceCode && (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                来源 {sourceCode}
              </span>
            )}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {range === '12m' ? '近 12 个月采购订单历史透视' : '全部历史采购订单透视'}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="inline-flex rounded-md border border-border bg-background p-0.5">
          {(['12m', 'all'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onRangeChange(key)}
              className={`h-6 rounded px-2 text-xs font-medium transition-colors ${
                range === key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {key === '12m' ? '近12月' : '全部'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onPickSupplier}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-muted"
        >
          <Search className="h-3.5 w-3.5" />
          <span>{hasSupplier ? '切换' : '选供应商'}</span>
        </button>
        <button
          type="button"
          disabled={!hasSupplier || loading}
          onClick={onRefresh}
          aria-label="刷新"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  </header>
);

export interface InsightKpiGridProps {
  metrics: SupplierInsightMetrics;
  range: InsightRange;
  currentAmount: number | null;
}

export const InsightKpiGrid: React.FC<InsightKpiGridProps> = ({
  metrics,
  range,
  currentAmount,
}) => (
  <section className="grid grid-cols-3 gap-3" data-testid="supplier-kpi-grid">
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-xs text-muted-foreground">历史订单数</div>
      <div className="mt-1.5 text-right text-xl font-semibold tabular-nums text-foreground">
        {metrics.totalCount.toLocaleString()} 笔
      </div>
      <div className="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">
        已生效 {metrics.effectiveCount.toLocaleString()} 笔
      </div>
    </div>

    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-xs text-muted-foreground">累计采购金额</div>
      <div className="mt-1.5 truncate text-right text-xl font-semibold tabular-nums text-foreground">
        {formatMoney(metrics.totalAmount, { currency: '¥' })}
      </div>
      <div className="mt-1 text-right text-[11px] text-muted-foreground">
        {range === '12m' ? '统计区间：近 12 个月' : '统计区间：全部历史'}
      </div>
    </div>

    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-xs text-muted-foreground">平均单笔金额</div>
      <div className="mt-1.5 truncate text-right text-xl font-semibold tabular-nums text-foreground">
        {formatMoney(metrics.avgAmount, { currency: '¥' })}
      </div>
      <div className="mt-1 truncate text-right text-[11px] tabular-nums">
        {metrics.deltaAmount !== null && metrics.deltaPercent !== null ? (
          <span className={metrics.deltaAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}>
            较均单 {formatMoney(metrics.deltaAmount, { currency: '¥', showPlus: true })} (
            {metrics.deltaPercent > 0 ? '+' : ''}
            {metrics.deltaPercent}%)
          </span>
        ) : currentAmount !== null ? (
          <span className="text-muted-foreground">
            本单金额 {formatMoney(currentAmount, { currency: '¥' })}
          </span>
        ) : (
          <span className="text-muted-foreground">原币价税合计均值</span>
        )}
      </div>
    </div>
  </section>
);

export interface RecentOrdersCardProps {
  orders: SupplierInsightMetrics['recentOrders'];
  sourceBillId: string;
  loading: boolean;
  onOpenOrder: (id: string) => void;
  onViewAll: () => void;
}

export const RecentOrdersCard: React.FC<RecentOrdersCardProps> = ({
  orders,
  sourceBillId,
  loading,
  onOpenOrder,
  onViewAll,
}) => (
  <section className="overflow-hidden rounded-lg border border-border bg-card">
    <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
      <div className="text-sm font-semibold text-foreground">
        最近采购单明细
        <span className="ml-2 text-xs font-normal text-muted-foreground">
          最近 {orders.length} 条
        </span>
      </div>
      <button
        type="button"
        onClick={onViewAll}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <span>查看全部采购单</span>
        <ExternalLink className="h-3 w-3" />
      </button>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs" data-testid="recent-orders-table">
        <thead className="border-b border-border bg-muted/40 text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">单据编码</th>
            <th className="px-3 py-2 font-medium">业务日期</th>
            <th className="px-3 py-2 font-medium">状态</th>
            <th className="px-4 py-2 text-right font-medium">原币价税合计</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                {loading ? '正在加载采购单...' : '暂无符合条件的采购订单'}
              </td>
            </tr>
          ) : (
            orders.map((row) => (
              <tr key={row.id} className="hover:bg-muted/30">
                <td className="px-4 py-2">
                  <button
                    type="button"
                    onClick={() => onOpenOrder(row.id)}
                    className="inline-flex items-center gap-1.5 font-mono font-medium text-primary hover:underline"
                  >
                    <span>{row.code || row.id}</span>
                    {sourceBillId && row.id === sourceBillId && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 font-sans text-[10px] text-primary">
                        当前单
                      </span>
                    )}
                  </button>
                </td>
                <td className="px-3 py-2 tabular-nums text-muted-foreground">
                  {formatDate(row.businessDate)}
                </td>
                <td className="px-3 py-2">
                  <BillStatusBadge status={row.billStatus} />
                </td>
                <td className="px-4 py-2 text-right font-medium tabular-nums text-foreground">
                  {formatMoney(row.originAmount, { currency: '¥' })}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </section>
);

export const EmptySupplierState: React.FC<{ onPickSupplier: () => void }> = ({
  onPickSupplier,
}) => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card py-14 text-center">
    <Building2 className="h-9 w-9 text-muted-foreground/60" />
    <div className="text-sm font-medium text-foreground">请选择供应商查看历史采购透视</div>
    <button
      type="button"
      onClick={onPickSupplier}
      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90"
    >
      <Search className="h-3.5 w-3.5" />
      <span>选择供应商</span>
    </button>
  </div>
);

export interface InsightFooterProps {
  hasSupplier: boolean;
  summaryText: string;
  loading: boolean;
  closing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const InsightFooter: React.FC<InsightFooterProps> = ({
  hasSupplier,
  summaryText,
  loading,
  closing,
  onCancel,
  onConfirm,
}) => (
  <footer className="shrink-0 flex items-center justify-between gap-3 border-t border-border bg-card px-5 py-3">
    <div
      className="min-w-0 truncate text-xs text-muted-foreground"
      title={hasSupplier ? summaryText : undefined}
    >
      {hasSupplier ? summaryText : '选择供应商后可生成历史采购摘要并回填表单'}
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        data-testid="btn-close-insight"
        disabled={closing}
        onClick={onCancel}
        className="h-8 rounded-md border border-border bg-background px-3.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
      >
        关闭
      </button>
      <button
        type="button"
        data-testid="btn-write-summary"
        disabled={!hasSupplier || loading || closing}
        onClick={onConfirm}
        className="h-8 rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        写入采购摘要
      </button>
    </div>
  </footer>
);
