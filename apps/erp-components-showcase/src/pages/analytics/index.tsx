import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExtAppNavCriteria, ExtAppSdk } from '@77hub/app-sdk';
import { RefreshCw } from 'lucide-react';
import '../../styles/globals.css';
import { ErrorBanner, formatMoney } from '../../../../../components/primitives';
import { openBillList } from '../../../../../components/erp/nav-drilldown';
import {
  ChartCard,
  buildCategoryBarOption,
  buildComboAxisOption,
  buildDistributionPieOption,
  buildTrendLineOption,
  type ChartClickParams,
} from '../../../../../components/data-views/echarts';
import { ShowcaseHeader } from '../../components/ShowcaseHeader';
import { aggregateBillAnalytics, type AnalyticsBillRow } from '../../lib/analytics-aggregator';

export interface AnalyticsPageProps {
  sdk: ExtAppSdk;
}

type AnalyticsEntity = 'PurOrder' | 'ArContract';

const ENTITY_TABS: ReadonlyArray<{
  entity: AnalyticsEntity;
  label: string;
  cpKind: 'vendor' | 'customer';
  cpLabel: string;
  cpIdField: string;
}> = [
  { entity: 'PurOrder', label: '采购订单', cpKind: 'vendor', cpLabel: '供应商', cpIdField: 'vendorId' },
  { entity: 'ArContract', label: '销售合同', cpKind: 'customer', cpLabel: '客户', cpIdField: 'customerId' },
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export default function AnalyticsPage({ sdk }: AnalyticsPageProps) {
  const [entity, setEntity] = useState<AnalyticsEntity>('PurOrder');
  const [rows, setRows] = useState<AnalyticsBillRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const cfg = ENTITY_TABS.find((item) => item.entity === entity) ?? ENTITY_TABS[0];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const cpFields =
      entity === 'PurOrder' ? ['vendorId', 'vendor.name'] : ['customerId', 'customer.name'];
    try {
      const res = await sdk.data.findMany<AnalyticsBillRow>(entity, {
        fields: [
          'id',
          'code',
          'billStatus',
          'businessDate',
          'originAmount',
          'createdOrgId',
          'createdOrg.name',
          ...cpFields,
        ],
        sorts: [{ field: 'businessDate', desc: true }],
        limit: 200,
        signal: sdk.lifecycle.signal,
      });
      setRows([...(res.items ?? [])]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [entity, sdk]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const summary = useMemo(
    () =>
      aggregateBillAnalytics(rows, {
        counterpartKind: cfg.cpKind,
        counterpartLabel: cfg.cpLabel,
      }),
    [rows, cfg.cpKind, cfg.cpLabel],
  );

  const trendOption = useMemo(
    () =>
      summary.monthlyTrend.categories.length > 0
        ? buildTrendLineOption(summary.monthlyTrend)
        : null,
    [summary.monthlyTrend],
  );

  const barOption = useMemo(
    () =>
      summary.counterpartRanking.categories.length > 0
        ? buildCategoryBarOption(summary.counterpartRanking)
        : null,
    [summary.counterpartRanking],
  );

  const pieOption = useMemo(
    () =>
      summary.statusDistribution.items.length > 0
        ? buildDistributionPieOption(summary.statusDistribution)
        : null,
    [summary.statusDistribution],
  );

  const comboOption = useMemo(
    () =>
      summary.orgComparison.categories.length > 0
        ? buildComboAxisOption(summary.orgComparison)
        : null,
    [summary.orgComparison],
  );

  const drilldownToList = useCallback(
    (criterias: ExtAppNavCriteria[], label: string) => {
      void openBillList(entity, { criterias, autoload: true }, sdk).catch((err) => {
        const msg = err instanceof Error ? err.message : `穿透${label}失败`;
        void sdk.ui.toast('error', msg);
      });
    },
    [entity, sdk],
  );

  const handleTrendClick = useCallback(
    (params: ChartClickParams) => {
      const data = asRecord(params.data);
      const start = typeof data?.startDate === 'string' ? data.startDate : '';
      const end = typeof data?.endDate === 'string' ? data.endDate : '';
      if (!start || !end) return;
      drilldownToList(
        [{ field: 'businessDate', op: 'between', value: [start, end] }],
        `${params.name} 月度明细`,
      );
    },
    [drilldownToList],
  );

  const handleBarClick = useCallback(
    (params: ChartClickParams) => {
      const data = asRecord(params.data);
      const cpId = typeof data?.counterpartId === 'string' ? data.counterpartId : '';
      if (!cpId) {
        void sdk.ui.toast('info', `${params.name} 暂无绑定${cfg.cpLabel}档案 ID`);
        return;
      }
      drilldownToList([{ field: cfg.cpIdField, op: 'eq', value: cpId }], params.name);
    },
    [cfg.cpIdField, cfg.cpLabel, drilldownToList, sdk],
  );

  const handlePieClick = useCallback(
    (params: ChartClickParams) => {
      const data = asRecord(params.data);
      const status = typeof data?.billStatus === 'string' ? data.billStatus : '';
      if (!status) return;
      drilldownToList([{ field: 'billStatus', op: 'eq', value: status }], params.name);
    },
    [drilldownToList],
  );

  const handleComboClick = useCallback(
    (params: ChartClickParams) => {
      const data = asRecord(params.data);
      const orgId = typeof data?.orgId === 'string' ? data.orgId : '';
      if (!orgId) {
        void sdk.ui.toast('info', `${params.name} 暂无绑定组织 ID`);
        return;
      }
      drilldownToList([{ field: 'createdOrgId', op: 'eq', value: orgId }], params.name);
    },
    [drilldownToList, sdk],
  );

  const kpiCards = [
    { label: '样本单据数', value: `${summary.totalCount.toLocaleString()} 张` },
    { label: '原币金额汇总', value: formatMoney(summary.totalAmount, { currency: '¥' }) },
    { label: '已生效单据', value: `${summary.effectiveCount.toLocaleString()} 张` },
    { label: '草稿 / 审批中', value: `${summary.pendingCount.toLocaleString()} 张` },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ShowcaseHeader
        sdk={sdk}
        activePage="analytics"
        extra={
          <>
            <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
              {ENTITY_TABS.map((item) => (
                <button
                  key={item.entity}
                  type="button"
                  onClick={() => setEntity(item.entity)}
                  className={`h-7 rounded px-2.5 text-xs font-medium transition-colors ${
                    item.entity === entity
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadData()}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>刷新</span>
            </button>
          </>
        }
      />

      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4 sm:px-6">
        {Boolean(error) && (
          <ErrorBanner error={error} title="加载经营分析数据失败" onRetry={() => void loadData()} />
        )}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpiCards.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-lg border border-border bg-card px-4 py-3 shadow-soft"
            >
              <div className="text-xs text-muted-foreground">{kpi.label}</div>
              <div className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground">
                {kpi.value}
              </div>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title={`${cfg.label}月度金额趋势`}
            subtitle="点击数据点按业务月份穿透至标准列表"
            option={trendOption}
            loading={loading}
            height={236}
            onItemClick={handleTrendClick}
          />
          <ChartCard
            title={`${cfg.cpLabel}金额排行 Top 8`}
            subtitle={`点击柱条按${cfg.cpLabel}条件穿透至标准列表`}
            option={barOption}
            loading={loading}
            height={236}
            onItemClick={handleBarClick}
          />
          <ChartCard
            title="单据状态分布占比"
            subtitle="点击扇区按单据状态穿透至标准列表"
            option={pieOption}
            loading={loading}
            height={236}
            onItemClick={handlePieClick}
          />
          <ChartCard
            title="各组织金额与单量对比"
            subtitle="左轴原币金额 · 右轴单据数 · 点击按组织穿透"
            option={comboOption}
            loading={loading}
            height={236}
            onItemClick={handleComboClick}
          />
        </section>
      </main>
    </div>
  );
}
