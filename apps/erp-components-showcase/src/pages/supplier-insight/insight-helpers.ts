import type { ExtAppFilterNode } from '@77hub/app-sdk';
import { formatDate, formatMoney, roundDecimal } from '../../../../../components/primitives';
import type { TrendLinePresetInput } from '../../../../../components/data-views/echarts';

export type InsightRange = '12m' | 'all';

export interface SupplierOrderRow {
  id: string;
  code?: string | null;
  billStatus?: string | null;
  businessDate?: string | number | null;
  originAmount?: number | string | null;
  vendorId?: string | null;
  vendor?: { name?: string | null } | null;
  createdOrg?: { name?: string | null } | null;
}

export interface SupplierInsightMetrics {
  totalCount: number;
  effectiveCount: number;
  totalAmount: number;
  avgAmount: number;
  deltaAmount: number | null;
  deltaPercent: number | null;
  monthlyTrend: TrendLinePresetInput;
  recentOrders: SupplierOrderRow[];
}

export interface SupplierInsightCloseResult {
  confirmed: true;
  supplierId: string;
  supplierName: string;
  summary: string;
}

function toFiniteNumber(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function parseOptionalAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 ? roundDecimal(n, 2) : null;
}

export function computeTwelveMonthsAgo(bizDate?: string | null): string {
  const normalized = bizDate ? formatDate(bizDate, '') : '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const cutoff = new Date(base.getFullYear() - 1, base.getMonth(), base.getDate());
  const y = cutoff.getFullYear();
  const m = String(cutoff.getMonth() + 1).padStart(2, '0');
  const d = String(cutoff.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthEndDate(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return `${ym}-28`;
  const lastDay = new Date(y, m, 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export function buildSupplierInsightMetrics(
  rows: readonly SupplierOrderRow[],
  currentAmount: number | null,
): SupplierInsightMetrics {
  let totalAmount = 0;
  let effectiveCount = 0;
  const monthMap = new Map<string, { amount: number; count: number }>();

  for (const row of rows) {
    const amount = toFiniteNumber(row.originAmount);
    totalAmount = roundDecimal(totalAmount + amount, 2);
    if (row.billStatus === 'BillStatus.effective') {
      effectiveCount += 1;
    }
    const formatted = formatDate(row.businessDate, '');
    if (formatted.length >= 7) {
      const ym = formatted.slice(0, 7);
      const bucket = monthMap.get(ym) ?? { amount: 0, count: 0 };
      bucket.amount = roundDecimal(bucket.amount + amount, 2);
      bucket.count += 1;
      monthMap.set(ym, bucket);
    }
  }

  const totalCount = rows.length;
  const avgAmount = totalCount > 0 ? roundDecimal(totalAmount / totalCount, 2) : 0;

  let deltaAmount: number | null = null;
  let deltaPercent: number | null = null;
  if (currentAmount !== null && avgAmount > 0) {
    deltaAmount = roundDecimal(currentAmount - avgAmount, 2);
    deltaPercent = roundDecimal((deltaAmount / avgAmount) * 100, 1);
  }

  const sortedMonths = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12);

  const monthlyTrend: TrendLinePresetInput = {
    categories: sortedMonths.map(([ym]) => ym),
    unit: '元',
    decimals: 2,
    area: true,
    yAxisName: '采购金额',
    series: [
      {
        name: '月度采购金额',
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

  const recentOrders = [...rows]
    .sort((a, b) => {
      const da = formatDate(a.businessDate, '');
      const db = formatDate(b.businessDate, '');
      if (da !== db) return db.localeCompare(da);
      return String(b.code ?? '').localeCompare(String(a.code ?? ''));
    })
    .slice(0, 10);

  return {
    totalCount,
    effectiveCount,
    totalAmount,
    avgAmount,
    deltaAmount,
    deltaPercent,
    monthlyTrend,
    recentOrders,
  };
}

export function buildPurOrderFilter(
  supplierId: string,
  range: InsightRange,
  bizDate?: string | null,
): ExtAppFilterNode {
  if (range === 'all') {
    return { field: 'vendorId', op: 'eq', value: supplierId };
  }
  return {
    logic: 'and',
    children: [
      { field: 'vendorId', op: 'eq', value: supplierId },
      { field: 'businessDate', op: 'gte', value: computeTwelveMonthsAgo(bizDate) },
    ],
  };
}

export function buildPurchaseSummaryText(input: {
  supplierName: string;
  range: InsightRange;
  totalCount: number;
  totalAmount: number;
  avgAmount: number;
}): string {
  const scopeLabel = input.range === '12m' ? '近12月' : '全部';
  const totalText = formatMoney(input.totalAmount, { currency: '¥' });
  const avgText = formatMoney(input.avgAmount, { currency: '¥' });
  return `供应商【${input.supplierName}】${scopeLabel}历史采购 ${input.totalCount} 笔，累计 ${totalText}，均单 ${avgText}`;
}
