import React, { useMemo } from 'react';
import { formatMoney, roundDecimal } from '../../../../../../components/primitives';
import { VirtualTable } from '../../../../../../components/data-views/virtual-table';
import {
  buildGridColumns,
  expandGridRows,
  type GridEntity,
  type RawGridBill,
} from './grid-helpers';

export interface VirtualBillPanelProps {
  entity: GridEntity;
  cpLabel: string;
  rawRows: ReadonlyArray<RawGridBill>;
  multiplier: 1 | 20;
  loading: boolean;
  selectedKeys: string[];
  onSelectedKeysChange: (keys: string[]) => void;
  onOpenRecord: (billId: string) => void;
}

export const VirtualBillPanel: React.FC<VirtualBillPanelProps> = ({
  entity,
  cpLabel,
  rawRows,
  multiplier,
  loading,
  selectedKeys,
  onSelectedKeysChange,
  onOpenRecord,
}) => {
  const rows = useMemo(
    () => expandGridRows(rawRows, entity, multiplier),
    [rawRows, entity, multiplier],
  );

  const totalAmount = useMemo(
    () => rows.reduce((sum, r) => roundDecimal(sum + r.originAmount, 2), 0),
    [rows],
  );

  const selectedAmount = useMemo(() => {
    if (selectedKeys.length === 0) return 0;
    const keySet = new Set(selectedKeys);
    let total = 0;
    for (const r of rows) {
      if (keySet.has(r.rowKey)) total = roundDecimal(total + r.originAmount, 2);
    }
    return total;
  }, [rows, selectedKeys]);

  const columns = useMemo(
    () => buildGridColumns(cpLabel, onOpenRecord),
    [cpLabel, onOpenRecord],
  );

  const summaryRow = useMemo(
    () => ({
      seq: '合计',
      code: `${rows.length.toLocaleString()} 行`,
      originAmount: (
        <span className="tabular-nums text-primary">
          {formatMoney(totalAmount, { currency: '¥' })}
        </span>
      ),
    }),
    [rows.length, totalAmount],
  );

  return (
    <VirtualTable
      columns={columns}
      data={rows}
      rowKey="rowKey"
      height={610}
      rowHeight={40}
      headerHeight={40}
      loading={loading}
      selectable
      selectedRowKeys={selectedKeys}
      onSelectionChange={onSelectedKeysChange}
      onRowClick={(row) => onOpenRecord(row.billId)}
      summaryRow={summaryRow}
      statusBarExtra={
        <div className="flex items-center gap-3 tabular-nums">
          {multiplier > 1 && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
              20x 性能压测（真实 {rawRows.length} × 20）
            </span>
          )}
          {selectedKeys.length > 0 && (
            <span>
              已选金额：
              <strong className="text-foreground">
                {formatMoney(selectedAmount, { currency: '¥' })}
              </strong>
            </span>
          )}
          <span>点击任意行穿透至单据详情</span>
        </div>
      }
    />
  );
};
