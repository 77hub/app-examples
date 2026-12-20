import React from 'react';
import { ExternalLink } from 'lucide-react';
import { BillStatusBadge, formatDate, formatMoney } from '../../../../../../components/primitives';
import type { VirtualTableColumn } from '../../../../../../components/data-views/virtual-table';

export type GridEntity = 'PurOrder' | 'ArContract';

export interface RawGridBill {
  id: string;
  code?: string;
  billStatus?: string;
  businessDate?: string | number | null;
  originAmount?: number | string | null;
  vendor?: { name?: string | null } | null;
  customer?: { name?: string | null } | null;
  createdOrgId?: string | null;
  createdOrg?: { name?: string | null } | null;
  attachmentsCount?: number | null;
  commentsCount?: number | null;
  description?: string | null;
}

export interface GridRow {
  rowKey: string;
  billId: string;
  seq: number;
  code: string;
  billStatus: string;
  counterpartName: string;
  orgName: string;
  businessDate: string;
  originAmount: number;
  attachmentsCount: number;
  commentsCount: number;
  description: string;
}

export const GRID_ENTITY_OPTIONS: ReadonlyArray<{
  entity: GridEntity;
  label: string;
  cpLabel: string;
}> = [
  { entity: 'PurOrder', label: '采购订单', cpLabel: '供应商' },
  { entity: 'ArContract', label: '销售合同', cpLabel: '客户' },
];

export function expandGridRows(
  rawRows: readonly RawGridBill[],
  entity: GridEntity,
  multiplier: 1 | 20,
): GridRow[] {
  const out: GridRow[] = [];
  for (let batch = 0; batch < multiplier; batch += 1) {
    for (let i = 0; i < rawRows.length; i += 1) {
      const item = rawRows[i];
      const cpName =
        entity === 'PurOrder' ? item.vendor?.name || '-' : item.customer?.name || '-';
      const amount = Number(item.originAmount ?? 0);
      out.push({
        rowKey: multiplier === 1 ? item.id : `${item.id}#${batch + 1}`,
        billId: item.id,
        seq: out.length + 1,
        code: item.code || item.id,
        billStatus: item.billStatus || '',
        counterpartName: cpName,
        orgName: item.createdOrg?.name || '-',
        businessDate: formatDate(item.businessDate),
        originAmount: Number.isFinite(amount) ? amount : 0,
        attachmentsCount: Number(item.attachmentsCount ?? 0) || 0,
        commentsCount: Number(item.commentsCount ?? 0) || 0,
        description: item.description?.trim() || '-',
      });
    }
  }
  return out;
}

export function buildGridColumns(
  cpLabel: string,
  onOpenRecord: (billId: string) => void,
): ReadonlyArray<VirtualTableColumn<GridRow>> {
  return [
    { key: 'seq', title: '#', width: 64, align: 'center', fixed: 'left' },
    {
      key: 'code',
      title: '单据编码',
      width: 210,
      fixed: 'left',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-foreground">{row.code}</span>
      ),
    },
    {
      key: 'billStatus',
      title: '状态',
      width: 110,
      fixed: 'left',
      ellipsis: false,
      render: (row) => <BillStatusBadge status={row.billStatus} />,
    },
    { key: 'counterpartName', title: cpLabel, width: 180 },
    { key: 'orgName', title: '所属组织', width: 180 },
    { key: 'businessDate', title: '业务日期', width: 120, align: 'center' },
    { key: 'attachmentsCount', title: '附件数', width: 88, align: 'right' },
    { key: 'commentsCount', title: '评论数', width: 88, align: 'right' },
    { key: 'description', title: '备注说明', width: 240 },
    {
      key: 'originAmount',
      title: '原币金额',
      width: 150,
      align: 'right',
      fixed: 'right',
      render: (row) => (
        <span className="font-medium tabular-nums">
          {formatMoney(row.originAmount, { currency: '¥' })}
        </span>
      ),
    },
    {
      key: 'action',
      title: '穿透',
      width: 88,
      align: 'center',
      fixed: 'right',
      ellipsis: false,
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenRecord(row.billId);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>查看</span>
          <ExternalLink className="h-3 w-3" />
        </button>
      ),
    },
  ];
}
