import React, { useEffect, useMemo, useState } from 'react';
import { getExtAppSdk } from '@77hub/app-sdk';
import { Loader2, Save, Search, X } from 'lucide-react';
import { ErrorBanner } from '../../primitives';
import { computeRowSubtotal, nextSubRowKey, SubTableEditor } from './SubTableEditor';
import type {
  BillFormFieldDef,
  BillFormProps,
  BillFormSubRow,
  BillFormSubmitPayload,
  BillFormSubmitResult,
} from './types';

function prepareInitialRows(
  initialItems: readonly BillFormSubRow[] | undefined,
  subTable: BillFormProps['subTable'],
): BillFormSubRow[] {
  if (!subTable) return [];
  return (initialItems ?? []).map((item) => {
    const row: BillFormSubRow = {
      ...item,
      _rowKey: item._rowKey || item.id || nextSubRowKey(),
      editFlag: item.editFlag ?? (item.id ? 'update' : 'add'),
    };
    const sub = computeRowSubtotal(row, subTable);
    if (sub !== undefined && subTable.subtotalField) {
      row[subTable.subtotalField] = sub;
    }
    return row;
  });
}

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  return false;
}

export const BillForm: React.FC<BillFormProps> = ({
  entity,
  billId,
  fields,
  subTable,
  initialValues,
  initialPickerLabels,
  initialItems,
  fnName = 'erpSaveBillDraft',
  onSubmit,
  onSuccess,
  onCancel,
  submitLabel,
  cancelLabel = '取消',
  readonly = false,
  className = '',
  sdk,
}) => {
  const resolvedSdk = sdk ?? getExtAppSdk();

  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...(initialValues ?? {}) }));
  const [pickerLabels, setPickerLabels] = useState<Record<string, string>>(() => ({
    ...(initialPickerLabels ?? {}),
  }));
  const [subRows, setSubRows] = useState<BillFormSubRow[]>(() =>
    prepareInitialRows(initialItems, subTable),
  );
  const [subPickerLabels, setSubPickerLabels] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);

  // 未保存更改脏状态同步给宿主，卸载时自动清除
  useEffect(() => {
    void resolvedSdk.lifecycle.setDirty(dirty).catch(() => {});
    return () => {
      void resolvedSdk.lifecycle.setDirty(false).catch(() => {});
    };
  }, [resolvedSdk, dirty]);

  const dateFields = useMemo(() => {
    const names = new Set<string>();
    for (const f of fields) {
      if (f.type === 'date') names.add(f.name);
    }
    for (const col of subTable?.columns ?? []) {
      if (col.type === 'date') names.add(`${subTable!.fieldName}.${col.name}`);
    }
    return Array.from(names);
  }, [fields, subTable]);

  const setFieldValue = (name: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setDirty(true);
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleOpenPicker = async (field: BillFormFieldDef) => {
    if (!field.pickerEntity) return;
    const currentId = typeof values[field.name] === 'string' ? (values[field.name] as string) : '';
    try {
      const picked = await resolvedSdk.picker.selectRecords(field.pickerEntity, {
        multiple: false,
        selectedIds: currentId ? [currentId] : [],
      });
      const first = picked?.[0];
      if (!first) return;
      setFieldValue(field.name, first.id);
      setPickerLabels((prev) => ({
        ...prev,
        [field.name]: first.name || first.code || first.id,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '参照选择失败';
      void resolvedSdk.ui.toast('error', msg);
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    for (const f of fields) {
      const val = values[f.name];
      if (f.required && isEmptyValue(val)) {
        errs[f.name] = `请填写${f.label}`;
        continue;
      }
      if (f.type === 'number' && !isEmptyValue(val)) {
        const num = Number(val);
        if (!Number.isFinite(num)) {
          errs[f.name] = `${f.label}必须为有效数字`;
        } else if (f.min !== undefined && num < f.min) {
          errs[f.name] = `${f.label}不能小于 ${f.min}`;
        } else if (f.max !== undefined && num > f.max) {
          errs[f.name] = `${f.label}不能大于 ${f.max}`;
        }
      }
    }

    if (subTable) {
      const activeRows = subRows.filter((r) => r.editFlag !== 'delete');
      const minRows = subTable.minRows ?? 0;
      if (activeRows.length < minRows) {
        errs[subTable.fieldName] = `请至少录入 ${minRows} 条${subTable.title || '明细'}`;
      }
      activeRows.forEach((row, idx) => {
        for (const col of subTable.columns) {
          if (!col.required) continue;
          const val = row[col.name];
          if (isEmptyValue(val)) {
            errs[`${subTable.fieldName}.${idx}.${col.name}`] = `必填`;
          } else if (col.type === 'number' && col.min !== undefined && Number(val) < col.min) {
            errs[`${subTable.fieldName}.${idx}.${col.name}`] = `≥ ${col.min}`;
          }
        }
      });
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (readonly || submitting) return;
    setSubmitError(null);
    if (!validate()) {
      void resolvedSdk.ui.toast('warning', '请先修正标红的必填项或数值范围');
      return;
    }

    const cleanedItems = subTable
      ? subRows.map((row) => {
          const copy = { ...row };
          delete copy._rowKey;
          return copy;
        })
      : undefined;

    const payload: BillFormSubmitPayload = {
      entity,
      ...(billId ? { id: billId } : {}),
      data: { ...values },
      ...(subTable ? { itemsField: subTable.fieldName, items: cleanedItems } : {}),
      dateFields,
    };

    setSubmitting(true);
    try {
      let result: BillFormSubmitResult = {};
      if (onSubmit) {
        const customRes = await onSubmit(payload);
        if (customRes && typeof customRes === 'object') result = customRes;
      } else {
        const fnRes = await resolvedSdk.fn.invoke<BillFormSubmitResult>(fnName, payload, {
          signal: resolvedSdk.lifecycle.signal,
        });
        if (!fnRes.ok) {
          throw fnRes.error ?? new Error('保存草稿失败');
        }
        const fnData = fnRes.data as Record<string, unknown> | undefined;
        if (fnData && fnData.success === false) {
          throw fnData;
        }
        result = (fnData as BillFormSubmitResult) ?? {};
      }

      setDirty(false);
      void resolvedSdk.ui.toast('success', billId ? '单据草稿已更新' : '单据草稿已保存');
      onSuccess?.(result);
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className={`space-y-5 ${className}`.trim()}>
      {Boolean(submitError) && (
        <ErrorBanner
          error={submitError}
          title="保存单据失败"
          onDismiss={() => setSubmitError(null)}
        />
      )}

      {/* 主表字段区 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const val = values[field.name];
          const err = fieldErrors[field.name];
          const isDisabled = readonly || Boolean(field.disabled);
          const colSpanClass = field.colSpan === 2 || field.type === 'textarea' ? 'sm:col-span-2' : '';

          return (
            <div key={field.name} className={`space-y-1 ${colSpanClass}`.trim()}>
              <label className="block text-xs font-medium text-foreground">
                <span>{field.label}</span>
                {field.required && <span className="ml-0.5 text-rose-500">*</span>}
              </label>

              {field.type === 'picker' ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => void handleOpenPicker(field)}
                    className={`inline-flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-left text-xs transition-colors disabled:opacity-60 ${
                      err
                        ? 'border-rose-500 bg-rose-500/5'
                        : 'border-border bg-background hover:bg-muted/40'
                    }`}
                  >
                    <span className={`truncate ${val ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {pickerLabels[field.name] ||
                        (field.pickerLabelField && values[field.pickerLabelField]
                          ? String(values[field.pickerLabelField])
                          : val
                            ? String(val)
                            : field.placeholder || `点击选择${field.label}`)}
                    </span>
                    <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                  {!isDisabled && Boolean(val) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFieldValue(field.name, '');
                        setPickerLabels((prev) => ({ ...prev, [field.name]: '' }));
                      }}
                      aria-label={`清空${field.label}`}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : field.type === 'select' ? (
                <select
                  disabled={isDisabled}
                  value={val === null || val === undefined ? '' : String(val)}
                  onChange={(e) => setFieldValue(field.name, e.target.value)}
                  className={`h-9 w-full rounded-md border bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60 ${
                    err ? 'border-rose-500' : 'border-border'
                  }`}
                >
                  <option value="">{field.placeholder || `请选择${field.label}`}</option>
                  {(field.options ?? []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  rows={3}
                  disabled={isDisabled}
                  value={val === null || val === undefined ? '' : String(val)}
                  placeholder={field.placeholder || `请输入${field.label}`}
                  onChange={(e) => setFieldValue(field.name, e.target.value)}
                  className={`w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60 ${
                    err ? 'border-rose-500' : 'border-border'
                  }`}
                />
              ) : (
                <input
                  type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                  disabled={isDisabled}
                  min={field.min}
                  max={field.max}
                  step={field.step ?? (field.type === 'number' ? 'any' : undefined)}
                  value={val === null || val === undefined ? '' : String(val)}
                  placeholder={field.placeholder || `请输入${field.label}`}
                  onChange={(e) => {
                    const nextVal =
                      field.type === 'number'
                        ? e.target.value === ''
                          ? ''
                          : Number(e.target.value)
                        : e.target.value;
                    setFieldValue(field.name, nextVal);
                  }}
                  className={`h-9 w-full rounded-md border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60 ${
                    field.type === 'number' ? 'tabular-nums' : ''
                  } ${err ? 'border-rose-500' : 'border-border'}`}
                />
              )}

              {err ? (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{err}</p>
              ) : field.helpText ? (
                <p className="text-[11px] text-muted-foreground">{field.helpText}</p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* 可选子表编辑区 */}
      {subTable && (
        <SubTableEditor
          sdk={resolvedSdk}
          config={subTable}
          rows={subRows}
          pickerLabels={subPickerLabels}
          errors={fieldErrors}
          readonly={readonly}
          onChange={(nextRows) => {
            setSubRows(nextRows);
            setDirty(true);
          }}
          onPickerLabelChange={(rowKey, colName, label) => {
            setSubPickerLabels((prev) => ({ ...prev, [`${rowKey}:${colName}`]: label }));
          }}
        />
      )}

      {/* 底部操作栏 */}
      {!readonly && (
        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          {onCancel && (
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{submitLabel || (billId ? '保存修改' : '保存草稿')}</span>
          </button>
        </div>
      )}
    </form>
  );
};
