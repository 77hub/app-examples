import React from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { formatMoney, safeAdd, safeMul } from '../../primitives';
import type {
  BillFormSubColumnDef,
  BillFormSubRow,
  BillFormSubTableConfig,
} from './types';

export interface SubTableEditorProps {
  sdk: ExtAppSdk;
  config: BillFormSubTableConfig;
  rows: readonly BillFormSubRow[];
  /** 行内参照展示名映射：`${rowKey}:${colName}` -> displayName */
  pickerLabels: Readonly<Record<string, string>>;
  errors: Readonly<Record<string, string>>;
  readonly?: boolean;
  onChange: (nextRows: BillFormSubRow[]) => void;
  onPickerLabelChange: (rowKey: string, colName: string, label: string) => void;
}

let rowSeq = 0;
export function nextSubRowKey(): string {
  rowSeq += 1;
  return `sub-row-${Date.now()}-${rowSeq}`;
}

export function computeRowSubtotal(
  row: BillFormSubRow,
  config: BillFormSubTableConfig,
): number | undefined {
  if (config.computeSubtotal) {
    return config.computeSubtotal(row);
  }
  if (config.qtyField && config.priceField && config.subtotalField) {
    const qty = Number(row[config.qtyField] ?? 0);
    const price = Number(row[config.priceField] ?? 0);
    if (Number.isFinite(qty) && Number.isFinite(price)) {
      return safeMul(qty, price, config.decimals ?? 2);
    }
  }
  return undefined;
}

export const SubTableEditor: React.FC<SubTableEditorProps> = ({
  sdk,
  config,
  rows,
  pickerLabels,
  errors,
  readonly = false,
  onChange,
  onPickerLabelChange,
}) => {
  const visibleRows = rows.filter((r) => r.editFlag !== 'delete');
  const decimals = config.decimals ?? 2;
  const currency = config.currency ?? '';

  const handleAddRow = () => {
    const base = config.defaultRow ? config.defaultRow() : {};
    const newRow: BillFormSubRow = {
      ...base,
      _rowKey: nextSubRowKey(),
      editFlag: 'add',
    };
    const sub = computeRowSubtotal(newRow, config);
    if (sub !== undefined && config.subtotalField) {
      newRow[config.subtotalField] = sub;
    }
    onChange([...rows, newRow]);
  };

  const handleDeleteRow = (targetKey: string) => {
    const next: BillFormSubRow[] = [];
    for (const row of rows) {
      if (row._rowKey !== targetKey) {
        next.push(row);
        continue;
      }
      if (row.id) {
        next.push({ ...row, editFlag: 'delete' });
      }
    }
    onChange(next);
  };

  const handleCellChange = (targetKey: string, colName: string, value: unknown) => {
    const next = rows.map((row) => {
      if (row._rowKey !== targetKey) return row;
      const updated: BillFormSubRow = {
        ...row,
        [colName]: value,
        editFlag: row.id ? 'update' : (row.editFlag ?? 'add'),
      };
      if (
        config.subtotalField &&
        (config.computeSubtotal ||
          colName === config.qtyField ||
          colName === config.priceField)
      ) {
        const sub = computeRowSubtotal(updated, config);
        if (sub !== undefined) {
          updated[config.subtotalField] = sub;
        }
      }
      return updated;
    });
    onChange(next);
  };

  const handlePickRecord = async (row: BillFormSubRow, col: BillFormSubColumnDef) => {
    if (!col.pickerEntity || !row._rowKey) return;
    const currentId = typeof row[col.name] === 'string' ? (row[col.name] as string) : '';
    try {
      const picked = await sdk.picker.selectRecords(col.pickerEntity, {
        multiple: false,
        selectedIds: currentId ? [currentId] : [],
      });
      const first = picked?.[0];
      if (!first) return;
      handleCellChange(row._rowKey, col.name, first.id);
      onPickerLabelChange(row._rowKey, col.name, first.name || first.code || first.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '参照选择失败';
      void sdk.ui.toast('error', msg);
    }
  };

  const summaryFieldSet = new Set(
    config.summaryFields ?? (config.subtotalField ? [config.subtotalField] : []),
  );

  const summaryTotals = React.useMemo(() => {
    const totals: Record<string, number> = {};
    for (const field of summaryFieldSet) {
      let acc = 0;
      for (const row of visibleRows) {
        const val = Number(row[field] ?? 0);
        if (Number.isFinite(val)) {
          acc = safeAdd(acc, val, decimals);
        }
      }
      totals[field] = acc;
    }
    return totals;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleRows, decimals, config.summaryFields, config.subtotalField]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-foreground">
            {config.title || '明细行'}
          </h3>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
            {visibleRows.length} 行
          </span>
        </div>
        {!readonly && (
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{config.addLabel || '新增行'}</span>
          </button>
        )}
      </div>

      {errors[config.fieldName] && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{errors[config.fieldName]}</p>
      )}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-muted-foreground">
              <th className="w-10 px-2.5 py-2 text-center font-medium">#</th>
              {config.columns.map((col) => (
                <th
                  key={col.name}
                  style={col.width ? { width: col.width } : undefined}
                  className="whitespace-nowrap px-2.5 py-2 font-medium"
                >
                  <span>{col.label}</span>
                  {col.required && <span className="ml-0.5 text-rose-500">*</span>}
                </th>
              ))}
              {!readonly && <th className="w-12 px-2 py-2 text-center font-medium">操作</th>}
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={config.columns.length + (readonly ? 1 : 2)}
                  className="px-4 py-6 text-center text-muted-foreground"
                >
                  暂无明细行{readonly ? '' : '，请点击右上角新增'}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIdx) => {
                const key = row._rowKey || row.id || `row-${rowIdx}`;
                return (
                  <tr key={key} className="align-top hover:bg-muted/20">
                    <td className="px-2.5 py-2 text-center tabular-nums text-muted-foreground">
                      {rowIdx + 1}
                    </td>
                    {config.columns.map((col) => {
                      const errKey = `${config.fieldName}.${rowIdx}.${col.name}`;
                      const cellErr = errors[errKey];
                      const raw = row[col.name];

                      return (
                        <td key={col.name} className="px-2 py-1.5">
                          {col.type === 'readonly' ? (
                            <div className="py-1.5 text-right tabular-nums font-medium text-foreground">
                              {formatMoney(raw, {
                                currency: col.currency ?? currency,
                                decimals: col.decimals ?? decimals,
                              })}
                            </div>
                          ) : col.type === 'picker' ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={readonly}
                                onClick={() => void handlePickRecord(row, col)}
                                className={`inline-flex h-8 w-full min-w-[120px] items-center justify-between gap-1 rounded border px-2 text-left text-xs transition-colors disabled:opacity-60 ${
                                  cellErr
                                    ? 'border-rose-500 bg-rose-500/5'
                                    : 'border-border bg-background hover:bg-muted/40'
                                }`}
                              >
                                <span className="truncate">
                                  {pickerLabels[`${key}:${col.name}`] ||
                                    (raw ? String(raw) : col.placeholder || `选择${col.label}`)}
                                </span>
                                <Search className="h-3 w-3 shrink-0 text-muted-foreground" />
                              </button>
                              {!readonly && Boolean(raw) && (
                                <button
                                  type="button"
                                  aria-label={`清空${col.label}`}
                                  onClick={() => {
                                    handleCellChange(key, col.name, '');
                                    onPickerLabelChange(key, col.name, '');
                                  }}
                                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          ) : col.type === 'select' ? (
                            <select
                              disabled={readonly}
                              value={raw === null || raw === undefined ? '' : String(raw)}
                              onChange={(e) => handleCellChange(key, col.name, e.target.value)}
                              className={`h-8 w-full min-w-[100px] rounded border bg-background px-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60 ${
                                cellErr ? 'border-rose-500' : 'border-border'
                              }`}
                            >
                              <option value="">{col.placeholder || '请选择'}</option>
                              {(col.options ?? []).map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                              disabled={readonly}
                              min={col.min}
                              step={col.step ?? (col.type === 'number' ? 'any' : undefined)}
                              value={raw === null || raw === undefined ? '' : String(raw)}
                              placeholder={col.placeholder}
                              onChange={(e) => {
                                const nextVal =
                                  col.type === 'number'
                                    ? e.target.value === ''
                                      ? ''
                                      : Number(e.target.value)
                                    : e.target.value;
                                handleCellChange(key, col.name, nextVal);
                              }}
                              className={`h-8 w-full min-w-[90px] rounded border bg-background px-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60 ${
                                col.type === 'number' ? 'text-right tabular-nums' : ''
                              } ${cellErr ? 'border-rose-500' : 'border-border'}`}
                            />
                          )}
                          {cellErr && (
                            <div className="mt-0.5 text-[10px] text-rose-600 dark:text-rose-400">
                              {cellErr}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    {!readonly && (
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(key)}
                          aria-label="删除该行"
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>

          {summaryFieldSet.size > 0 && visibleRows.length > 0 && (
            <tfoot>
              <tr className="border-t border-border bg-muted/40 font-medium text-foreground">
                <td className="px-2.5 py-2 text-center text-muted-foreground">合计</td>
                {config.columns.map((col) => (
                  <td key={col.name} className="px-2.5 py-2 text-right tabular-nums">
                    {summaryFieldSet.has(col.name)
                      ? formatMoney(summaryTotals[col.name], {
                          currency: col.currency ?? currency,
                          decimals: col.decimals ?? decimals,
                        })
                      : ''}
                  </td>
                ))}
                {!readonly && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
