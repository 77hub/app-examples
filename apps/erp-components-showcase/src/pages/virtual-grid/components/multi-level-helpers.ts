import type { ReactNode } from 'react';
import { formatMoney, roundDecimal } from '../../../../../../components/primitives';
import type { MultiLevelColumn } from '../../../../../../components/data-views/multi-level-table';
import type { GridEntity, RawGridBill } from './grid-helpers';

export interface MultiLevelReportRow {
  rowKey: string;
  isSubtotal: boolean;
  orgId: string;
  orgName: string;
  counterpartName: string;
  totalCount: number;
  draftCount: number;
  pendingCount: number;
  effectiveCount: number;
  totalAmount: number;
  effectiveAmount: number;
  pendingAmount: number;
  avgAmount: number;
  effectiveRate: number;
}

interface BucketAcc {
  orgId: string;
  orgName: string;
  counterpartName: string;
  totalCount: number;
  draftCount: number;
  pendingCount: number;
  effectiveCount: number;
  totalAmount: number;
  effectiveAmount: number;
  pendingAmount: number;
}

function classifyStatus(status?: string): 'draft' | 'pending' | 'effective' | 'other' {
  if (!status) return 'other';
  if (status === 'BillStatus.draft') return 'draft';
  if (status === 'BillStatus.submitted' || status === 'BillStatus.approving') return 'pending';
  if (status === 'BillStatus.effective' || status === 'BillStatus.closed') return 'effective';
  return 'other';
}

function finalizeBucket(
  rowKey: string,
  isSubtotal: boolean,
  acc: BucketAcc,
): MultiLevelReportRow {
  const avgAmount = acc.totalCount > 0 ? roundDecimal(acc.totalAmount / acc.totalCount, 2) : 0;
  const effectiveRate =
    acc.totalAmount > 0
      ? roundDecimal(acc.effectiveAmount / acc.totalAmount, 4)
      : acc.totalCount > 0
        ? roundDecimal(acc.effectiveCount / acc.totalCount, 4)
        : 0;

  return {
    rowKey,
    isSubtotal,
    orgId: acc.orgId,
    orgName: acc.orgName,
    counterpartName: acc.counterpartName,
    totalCount: acc.totalCount,
    draftCount: acc.draftCount,
    pendingCount: acc.pendingCount,
    effectiveCount: acc.effectiveCount,
    totalAmount: roundDecimal(acc.totalAmount, 2),
    effectiveAmount: roundDecimal(acc.effectiveAmount, 2),
    pendingAmount: roundDecimal(acc.pendingAmount, 2),
    avgAmount,
    effectiveRate,
  };
}

function accumulate(acc: BucketAcc, bill: RawGridBill): void {
  const amt = Number(bill.originAmount ?? 0);
  const safeAmt = Number.isFinite(amt) ? amt : 0;
  const kind = classifyStatus(bill.billStatus);

  acc.totalCount += 1;
  acc.totalAmount = roundDecimal(acc.totalAmount + safeAmt, 2);

  if (kind === 'draft') {
    acc.draftCount += 1;
    acc.pendingAmount = roundDecimal(acc.pendingAmount + safeAmt, 2);
  } else if (kind === 'pending') {
    acc.pendingCount += 1;
    acc.pendingAmount = roundDecimal(acc.pendingAmount + safeAmt, 2);
  } else if (kind === 'effective') {
    acc.effectiveCount += 1;
    acc.effectiveAmount = roundDecimal(acc.effectiveAmount + safeAmt, 2);
  }
}

/**
 * 将真实 ERP 单据按「所属组织 × 往来单位」两级维度聚合，生成含组织小计行的多级表头分析数据集。
 */
export function buildMultiLevelReportData(
  rawRows: ReadonlyArray<RawGridBill>,
  entity: GridEntity,
): { rows: MultiLevelReportRow[]; summaryRow: Partial<Record<string, ReactNode>> } {
  const orgMap = new Map<
    string,
    {
      subtotal: BucketAcc;
      details: Map<string, BucketAcc>;
    }
  >();

  const grandAcc: BucketAcc = {
    orgId: '',
    orgName: '全部组织合计',
    counterpartName: '',
    totalCount: 0,
    draftCount: 0,
    pendingCount: 0,
    effectiveCount: 0,
    totalAmount: 0,
    effectiveAmount: 0,
    pendingAmount: 0,
  };

  for (const bill of rawRows) {
    const orgId = bill.createdOrgId || '__unassigned__';
    const orgName = bill.createdOrg?.name?.trim() || '未分配组织';
    const cpName =
      (entity === 'PurOrder' ? bill.vendor?.name : bill.customer?.name)?.trim() || '未指定往来方';

    let orgGroup = orgMap.get(orgId);
    if (!orgGroup) {
      orgGroup = {
        subtotal: {
          orgId,
          orgName,
          counterpartName: '组织小计',
          totalCount: 0,
          draftCount: 0,
          pendingCount: 0,
          effectiveCount: 0,
          totalAmount: 0,
          effectiveAmount: 0,
          pendingAmount: 0,
        },
        details: new Map(),
      };
      orgMap.set(orgId, orgGroup);
    }

    accumulate(orgGroup.subtotal, bill);
    accumulate(grandAcc, bill);

    let detail = orgGroup.details.get(cpName);
    if (!detail) {
      detail = {
        orgId,
        orgName,
        counterpartName: cpName,
        totalCount: 0,
        draftCount: 0,
        pendingCount: 0,
        effectiveCount: 0,
        totalAmount: 0,
        effectiveAmount: 0,
        pendingAmount: 0,
      };
      orgGroup.details.set(cpName, detail);
    }
    accumulate(detail, bill);
  }

  const sortedOrgs = Array.from(orgMap.values()).sort(
    (a, b) => b.subtotal.totalAmount - a.subtotal.totalAmount || b.subtotal.totalCount - a.subtotal.totalCount,
  );

  const rows: MultiLevelReportRow[] = [];
  for (const group of sortedOrgs) {
    rows.push(finalizeBucket(`sub:${group.subtotal.orgId}`, true, group.subtotal));
    const detailList = Array.from(group.details.values()).sort(
      (a, b) => b.totalAmount - a.totalAmount || b.totalCount - a.totalCount,
    );
    for (const det of detailList) {
      rows.push(finalizeBucket(`det:${det.orgId}:${det.counterpartName}`, false, det));
    }
  }

  const grandRow = finalizeBucket('grand', true, grandAcc);

  const summaryRow: Partial<Record<string, ReactNode>> = {
    orgName: '全部组织合计',
    counterpartName: `${sortedOrgs.length} 个组织`,
    totalCount: grandRow.totalCount.toLocaleString(),
    draftCount: grandRow.draftCount.toLocaleString(),
    pendingCount: grandRow.pendingCount.toLocaleString(),
    effectiveCount: grandRow.effectiveCount.toLocaleString(),
    totalAmount: formatMoney(grandRow.totalAmount, { currency: '¥' }),
    effectiveAmount: formatMoney(grandRow.effectiveAmount, { currency: '¥' }),
    pendingAmount: formatMoney(grandRow.pendingAmount, { currency: '¥' }),
    avgAmount: formatMoney(grandRow.avgAmount, { currency: '¥' }),
    effectiveRate: `${roundDecimal(grandRow.effectiveRate * 100, 1).toFixed(1)}%`,
  };

  return { rows, summaryRow };
}

export function buildMultiLevelColumns(
  cpLabel: string,
): ReadonlyArray<MultiLevelColumn<MultiLevelReportRow>> {
  return [
    {
      key: 'dim',
      title: '业务汇总维度',
      fixed: 'left',
      children: [
        {
          key: 'orgName',
          title: '所属组织',
          width: 190,
          render: (row) => (row.isSubtotal ? row.orgName : ''),
        },
        {
          key: 'counterpartName',
          title: cpLabel,
          width: 170,
        },
      ],
    },
    {
      key: 'statusCounts',
      title: '单据状态分布（张）',
      children: [
        { key: 'totalCount', title: '单据总数', width: 92, numberFormat: { decimals: 0 } },
        { key: 'draftCount', title: '草稿', width: 82, numberFormat: { decimals: 0 } },
        { key: 'pendingCount', title: '提交/审批', width: 94, numberFormat: { decimals: 0 } },
        { key: 'effectiveCount', title: '已生效', width: 86, numberFormat: { decimals: 0 } },
      ],
    },
    {
      key: 'financials',
      title: '原币金额与执行质量',
      children: [
        {
          key: 'amountSplit',
          title: '金额结构（¥）',
          children: [
            {
              key: 'totalAmount',
              title: '原币总额',
              width: 146,
              numberFormat: { prefix: '¥', decimals: 2 },
            },
            {
              key: 'effectiveAmount',
              title: '已生效金额',
              width: 146,
              numberFormat: { prefix: '¥', decimals: 2 },
            },
            {
              key: 'pendingAmount',
              title: '待审/草稿金额',
              width: 146,
              numberFormat: { prefix: '¥', decimals: 2 },
            },
          ],
        },
        {
          key: 'kpiMetrics',
          title: '执行指标',
          children: [
            {
              key: 'avgAmount',
              title: '单均金额',
              width: 132,
              numberFormat: { prefix: '¥', decimals: 2 },
            },
            {
              key: 'effectiveRate',
              title: '生效占比',
              width: 96,
              numberFormat: { isPercent: true, suffix: '%', decimals: 1 },
            },
          ],
        },
      ],
    },
  ];
}
