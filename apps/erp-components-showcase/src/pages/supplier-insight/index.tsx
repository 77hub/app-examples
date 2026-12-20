import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExtAppContext, ExtAppSdk } from '@77hub/app-sdk';
import '../../styles/globals.css';
import { ErrorBanner } from '../../../../../components/primitives';
import { openBillList, openBillRecord, readRouteStringParam } from '../../../../../components/erp/nav-drilldown';
import { ChartCard, buildTrendLineOption, type ChartClickParams } from '../../../../../components/data-views/echarts';
import { EmptySupplierState, InsightFooter, InsightHeader, InsightKpiGrid, RecentOrdersCard } from './InsightSections';
import {
  buildPurOrderFilter,
  buildPurchaseSummaryText,
  buildSupplierInsightMetrics,
  parseOptionalAmount,
  type InsightRange,
  type SupplierInsightCloseResult,
  type SupplierOrderRow,
} from './insight-helpers';

export interface SupplierInsightPageProps {
  sdk: ExtAppSdk;
}

const ORDER_FIELDS = ['id', 'code', 'billStatus', 'businessDate', 'originAmount', 'vendorId', 'vendor.name'] as const;

export default function SupplierInsightPage({ sdk }: SupplierInsightPageProps) {
  const [appCtx, setAppCtx] = useState<ExtAppContext | null>(null);
  const [ctxReady, setCtxReady] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [sourceBillId, setSourceBillId] = useState('');
  const [sourceCode, setSourceCode] = useState('');
  const [currentAmount, setCurrentAmount] = useState<number | null>(null);
  const [range, setRange] = useState<InsightRange>('12m');
  const [rows, setRows] = useState<SupplierOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [closing, setClosing] = useState(false);
  const reqSeqRef = useRef(0);

  const mountMode = appCtx?.mountMode ?? sdk.context.mountMode;
  const isOverlayMode = mountMode === 'drawer' || mountMode === 'dialog';

  const applyContext = useCallback((ctx: ExtAppContext) => {
    setAppCtx(ctx);
    const rp = ctx.routeParams ?? {};
    const [nextId, nextName, nextBillId, nextCode] = ['supplierId', 'supplierName', 'sourceBillId', 'sourceCode'].map((k) =>
      readRouteStringParam(rp, k),
    );
    const nextAmt = parseOptionalAmount(rp.currentAmount);
    if (nextId) setSupplierId(nextId);
    if (nextName) setSupplierName(nextName);
    if (nextBillId) setSourceBillId(nextBillId);
    if (nextCode) setSourceCode(nextCode);
    if (nextAmt !== null) setCurrentAmount(nextAmt);
    setCtxReady(true);
  }, []);

  useEffect(() => {
    let active = true;
    void sdk.context
      .getContext({ signal: sdk.lifecycle.signal })
      .then((ctx) => active && applyContext(ctx))
      .catch(() => active && setCtxReady(true));
    const unsub = sdk.context.onContextChange((nextCtx) => active && applyContext(nextCtx));
    return () => {
      active = false;
      unsub();
    };
  }, [applyContext, sdk]);

  const loadOrders = useCallback(
    async (targetSupplierId: string, targetRange: InsightRange) => {
      if (!targetSupplierId) {
        setRows([]);
        setError(null);
        return;
      }
      const seq = ++reqSeqRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await sdk.data.findMany<SupplierOrderRow>('PurOrder', {
          fields: ORDER_FIELDS,
          filter: buildPurOrderFilter(targetSupplierId, targetRange, appCtx?.bizDate),
          sorts: [{ field: 'businessDate', desc: true }],
          limit: 200,
          signal: sdk.lifecycle.signal,
        });
        if (seq === reqSeqRef.current) setRows([...(res.items ?? [])]);
      } catch (err) {
        if (seq === reqSeqRef.current) setError(err);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [appCtx?.bizDate, sdk],
  );

  useEffect(() => {
    if (ctxReady) void loadOrders(supplierId, range);
  }, [ctxReady, loadOrders, range, supplierId]);

  const metrics = useMemo(() => buildSupplierInsightMetrics(rows, currentAmount), [currentAmount, rows]);
  const displayName = supplierName || rows[0]?.vendor?.name?.trim() || supplierId || '未选择供应商';
  const trendOption = useMemo(
    () => (metrics.monthlyTrend.categories.length > 0 ? buildTrendLineOption(metrics.monthlyTrend) : null),
    [metrics.monthlyTrend],
  );
  const summaryText = useMemo(
    () =>
      buildPurchaseSummaryText({
        supplierName: displayName,
        range,
        totalCount: metrics.totalCount,
        totalAmount: metrics.totalAmount,
        avgAmount: metrics.avgAmount,
      }),
    [displayName, metrics.avgAmount, metrics.totalAmount, metrics.totalCount, range],
  );

  const handlePickSupplier = async () => {
    try {
      const picked = await sdk.picker.selectRecords('Vendor', {
        multiple: false,
        selectedIds: supplierId ? [supplierId] : undefined,
      });
      if (picked[0]?.id) {
        setSupplierId(picked[0].id);
        setSupplierName(picked[0].name || '');
        setSourceBillId('');
        setSourceCode('');
        setCurrentAmount(null);
      }
    } catch (err) {
      void sdk.ui.toast('error', err instanceof Error ? err.message : '选择供应商失败');
    }
  };

  const handleTrendClick = useCallback(
    (params: ChartClickParams) => {
      const data = params.data && typeof params.data === 'object' ? (params.data as Record<string, unknown>) : null;
      const start = typeof data?.startDate === 'string' ? data.startDate : '';
      const end = typeof data?.endDate === 'string' ? data.endDate : '';
      if (!supplierId || !start || !end) return;
      void openBillList(
        'PurOrder',
        {
          autoload: true,
          criterias: [
            { field: 'vendorId', op: 'eq', value: supplierId },
            { field: 'businessDate', op: 'between', value: [start, end] },
          ],
        },
        sdk,
      ).catch((err) => void sdk.ui.toast('error', err instanceof Error ? err.message : '打开采购单列表失败'));
    },
    [sdk, supplierId],
  );

  const handleClose = async (payload?: SupplierInsightCloseResult) => {
    if (closing) return;
    setClosing(true);
    try {
      await sdk.ui.close(payload);
    } catch (err) {
      setClosing(false);
      void sdk.ui.toast('error', err instanceof Error ? err.message : '关闭透视面板失败');
    }
  };

  return (
    <div
      data-testid="supplier-insight-page"
      data-mount-mode={mountMode}
      className="flex h-screen flex-col overflow-hidden bg-background text-foreground"
    >
      <InsightHeader
        displayName={displayName}
        sourceCode={sourceCode}
        isOverlayMode={isOverlayMode}
        range={range}
        hasSupplier={Boolean(supplierId)}
        loading={loading}
        onRangeChange={setRange}
        onPickSupplier={() => void handlePickSupplier()}
        onRefresh={() => void loadOrders(supplierId, range)}
      />

      <main className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {!supplierId ? (
          <EmptySupplierState onPickSupplier={() => void handlePickSupplier()} />
        ) : (
          <>
            {Boolean(error) && (
              <ErrorBanner error={error} title="加载采购订单数据失败" onRetry={() => void loadOrders(supplierId, range)} />
            )}
            <InsightKpiGrid metrics={metrics} range={range} currentAmount={currentAmount} />
            <ChartCard
              title="近月采购金额趋势"
              subtitle="点击数据点按供应商与业务月份穿透至采购订单列表"
              option={trendOption}
              loading={loading}
              height={208}
              emptyText={range === '12m' ? '近 12 个月暂无采购订单，可切换「全部」查看历史' : '该供应商暂无采购订单'}
              onItemClick={handleTrendClick}
              extra={
                range === '12m' && !loading && rows.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setRange('all')}
                    className="rounded border border-border px-2 py-1 text-xs font-medium text-primary hover:bg-muted"
                  >
                    查看全部历史
                  </button>
                ) : undefined
              }
            />
            <RecentOrdersCard
              orders={metrics.recentOrders}
              sourceBillId={sourceBillId}
              loading={loading}
              onOpenOrder={(id) =>
                void openBillRecord('PurOrder', id, { mode: 'view' }, sdk).catch((err) =>
                  void sdk.ui.toast('error', err instanceof Error ? err.message : '打开采购单失败'),
                )
              }
              onViewAll={() =>
                void openBillList('PurOrder', { autoload: true, criterias: [{ field: 'vendorId', op: 'eq', value: supplierId }] }, sdk)
              }
            />
          </>
        )}
      </main>

      <InsightFooter
        hasSupplier={Boolean(supplierId)}
        summaryText={summaryText}
        loading={loading}
        closing={closing}
        onCancel={() => void handleClose(undefined)}
        onConfirm={() =>
          void handleClose({ confirmed: true, supplierId, supplierName: displayName, summary: summaryText })
        }
      />
    </div>
  );
}
