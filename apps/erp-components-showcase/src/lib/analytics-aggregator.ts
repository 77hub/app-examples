import { formatDate, roundDecimal } from '../../../../components/primitives';
import type {
  CategoryBarPresetInput,
  ComboAxisPresetInput,
  DistributionPiePresetInput,
  TrendLinePresetInput,
} from '../../../../components/data-views/echarts';

export interface AnalyticsBillRow {
  id: string;
  code?: string;
  billStatus?: string;
  businessDate?: string | number | null;
  originAmount?: number | string | null;
  createdOrgId?: string | null;
  createdOrg?: { name?: string | null } | null;
  vendorId?: string | null;
  vendor?: { name?: string | null } | null;
  customerId?: string | null;
  customer?: { name?: string | null } | null;
}

export interface AnalyticsSummary {
  totalCount: number;
  totalAmount: number;
  effectiveCount: number;
  pendingCount: number;
  monthlyTrend: TrendLinePresetInput;
  counterpartRanking: CategoryBarPresetInput;
  statusDistribution: DistributionPiePresetInput;
  orgComparison: ComboAxisPresetInput;
}

const STATUS_LABEL_MAP: Record<string, { label: string; color: string }> = {
  'BillStatus.effective': { label: '已生效', color: '#10B981' },
  'BillStatus.approving': { label: '审批中', color: '#F59E0B' },
  'BillStatus.submitted': { label: '已提交', color: '#0EA5E9' },
  'BillStatus.draft': { label: '草稿', color: '#64748B' },
  'BillStatus.unsubmitted': { label: '未提交', color: '#64748B' },
  'BillStatus.recalled': { label: '已撤回', color: '#8B5CF6' },
  'BillStatus.restarted': { label: '重新发起', color: '#A855F7' },
  'BillStatus.denied': { label: '已驳回', color: '#EF4444' },
  'BillStatus.closed': { label: '已关闭', color: '#94A3B8' },
  'BillStatus.aborted': { label: '已作废', color: '#CBD5E1' },
};

function toNumber(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function monthEndDate(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return `${ym}-28`;
  const lastDay = new Date(y, m, 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export function aggregateBillAnalytics(
  rows: readonly AnalyticsBillRow[],
  options: {
    counterpartKind: 'vendor' | 'customer';
    counterpartLabel: string;
  },
): AnalyticsSummary {
  let totalAmount = 0;
  let effectiveCount = 0;
  let pendingCount = 0;

  const monthMap = new Map<string, { amount: number; count: number }>();
  const counterpartMap = new Map<string, { id: string; name: string; amount: number; count: number }>();
  const statusMap = new Map<string, { status: string; count: number; amount: number }>();
  const orgMap = new Map<string, { id: string; name: string; amount: number; count: number }>();

  for (const row of rows) {
    const amount = toNumber(row.originAmount);
    totalAmount = roundDecimal(totalAmount + amount, 2);

    const status = String(row.billStatus || 'BillStatus.draft');
    if (status === 'BillStatus.effective') effectiveCount += 1;
    if (status === 'BillStatus.draft' || status === 'BillStatus.submitted' || status === 'BillStatus.approving') {
      pendingCount += 1;
    }

    const statusBucket = statusMap.get(status) ?? { status, count: 0, amount: 0 };
    statusBucket.count += 1;
    statusBucket.amount = roundDecimal(statusBucket.amount + amount, 2);
    statusMap.set(status, statusBucket);

    const formattedDate = formatDate(row.businessDate, '');
    if (formattedDate && formattedDate.length >= 7) {
      const ym = formattedDate.slice(0, 7);
      const bucket = monthMap.get(ym) ?? { amount: 0, count: 0 };
      bucket.amount = roundDecimal(bucket.amount + amount, 2);
      bucket.count += 1;
      monthMap.set(ym, bucket);
    }

    const cpId =
      options.counterpartKind === 'vendor' ? (row.vendorId ?? '') : (row.customerId ?? '');
    const cpName =
      (options.counterpartKind === 'vendor' ? row.vendor?.name : row.customer?.name)?.trim() ||
      `未指定${options.counterpartLabel}`;
    const cpKey = cpId || `UNNAMED::${cpName}`;
    const cpBucket = counterpartMap.get(cpKey) ?? {
      id: cpId,
      name: cpName,
      amount: 0,
      count: 0,
    };
    cpBucket.amount = roundDecimal(cpBucket.amount + amount, 2);
    cpBucket.count += 1;
    counterpartMap.set(cpKey, cpBucket);

    const orgId = row.createdOrgId ?? '';
    const orgName = row.createdOrg?.name?.trim() || '未指定组织';
    const orgKey = orgId || `UNNAMED::${orgName}`;
    const orgBucket = orgMap.get(orgKey) ?? { id: orgId, name: orgName, amount: 0, count: 0 };
    orgBucket.amount = roundDecimal(orgBucket.amount + amount, 2);
    orgBucket.count += 1;
    orgMap.set(orgKey, orgBucket);
  }

  // 1. 月度趋势（最近 12 个有数据的月份，按时间升序）
  const sortedMonths = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12);

  const monthlyTrend: TrendLinePresetInput = {
    categories: sortedMonths.map(([ym]) => ym),
    unit: '元',
    decimals: 2,
    area: true,
    yAxisName: '金额',
    series: [
      {
        name: '月度单据金额',
        data: sortedMonths.map(([ym, bucket]) => ({
          value: bucket.amount,
          month: ym,
          startDate: `${ym}-01`,
          endDate: monthEndDate(ym),
          count: bucket.count,
        })),
      },
    ],
  };

  // 2. 往来单位金额排行（Top 8，横向条形图）
  const topCounterparts = Array.from(counterpartMap.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .slice(0, 8);

  const counterpartRanking: CategoryBarPresetInput = {
    categories: topCounterparts.map((item) => item.name),
    orientation: 'horizontal',
    unit: '元',
    decimals: 2,
    showValueLabel: false,
    series: [
      {
        name: '原币金额',
        data: topCounterparts.map((item) => ({
          value: item.amount,
          counterpartId: item.id,
          counterpartName: item.name,
          count: item.count,
        })),
      },
    ],
  };

  // 3. 单据状态占比（环形图）
  const statusItems = Array.from(statusMap.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => {
      const cfg = STATUS_LABEL_MAP[entry.status];
      const short = entry.status.includes('.')
        ? entry.status.slice(entry.status.lastIndexOf('.') + 1)
        : entry.status;
      return {
        name: cfg?.label ?? short,
        value: entry.count,
        color: cfg?.color,
        billStatus: entry.status,
        amount: entry.amount,
      };
    });

  const statusDistribution: DistributionPiePresetInput = {
    items: statusItems,
    seriesName: '单据状态分布',
    unit: '张',
    decimals: 0,
    donut: true,
    centerTitle: '单据总数',
    centerValue: `${rows.length}`,
    legendPosition: 'right',
    showLabel: true,
  };

  // 4. 组织金额与单量对比（双轴柱折组合图）
  const topOrgs = Array.from(orgMap.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .slice(0, 8);

  const orgComparison: ComboAxisPresetInput = {
    categories: topOrgs.map((item) => item.name),
    leftAxis: { unit: '元', decimals: 2 },
    rightAxis: { unit: '张', decimals: 0, compactAxis: false },
    series: [
      {
        name: '原币金额',
        type: 'bar',
        yAxisIndex: 0,
        data: topOrgs.map((item) => ({
          value: item.amount,
          orgId: item.id,
          orgName: item.name,
        })),
      },
      {
        name: '单据数',
        type: 'line',
        yAxisIndex: 1,
        data: topOrgs.map((item) => ({
          value: item.count,
          orgId: item.id,
          orgName: item.name,
        })),
      },
    ],
  };

  return {
    totalCount: rows.length,
    totalAmount,
    effectiveCount,
    pendingCount,
    monthlyTrend,
    counterpartRanking,
    statusDistribution,
    orgComparison,
  };
}
