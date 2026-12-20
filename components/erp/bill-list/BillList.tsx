import React from 'react';
import { getExtAppSdk, type ExtAppPickedRecord } from '@77hub/app-sdk';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  BillStatusBadge,
  ErrorBanner,
  formatDate,
  formatDateTime,
  formatMoney,
} from '../../primitives';
import type {
  BillListColumn,
  BillListFilterDef,
  BillListPickerFilter,
  BillListProps,
  BillListRow,
} from './types';
import { getValueByPath, useBillList } from './useBillList';

function isPickedRecords(v: unknown): v is readonly ExtAppPickedRecord[] {
  if (!Array.isArray(v)) return false;
  return v.length === 0 || (typeof v[0] === 'object' && v[0] !== null);
}

export function BillList<T extends BillListRow = BillListRow>({
  entity,
  columns,
  statusField,
  statusTabs,
  defaultStatus = 'ALL',
  searchFields,
  searchPlaceholder = '输入关键字搜索...',
  filters,
  baseFilter,
  defaultSorts,
  extraFields,
  pageSize = 20,
  rowActions,
  onRowClick,
  toolbarExtra,
  emptyText = '暂无符合条件的单据记录',
  refreshKey,
  className = '',
  sdk,
}: BillListProps<T>) {
  const {
    items,
    total,
    page,
    totalPages,
    hasNextPage,
    loading,
    error,
    metadata,
    activeStatus,
    keyword,
    filterValues,
    sorts,
    fieldEnumOptionsMap,
    setPage,
    setKeyword,
    setActiveStatus,
    setFilterValue,
    resetFilters,
    toggleSort,
    reload,
    getFieldLabel,
    getEnumLabel,
  } = useBillList<T>({
    entity,
    columns,
    statusField,
    defaultStatus,
    searchFields,
    filters,
    baseFilter,
    defaultSorts,
    extraFields,
    pageSize,
    refreshKey,
    sdk,
  });

  const resolvedSdk = sdk ?? getExtAppSdk();
  const hasActionsCol = Boolean(rowActions);
  const hasActiveFilter =
    Boolean(keyword.trim()) ||
    Object.values(filterValues).some((v) =>
      Array.isArray(v) ? v.some(Boolean) : Boolean(v),
    );

  const handleOpenPicker = async (filterDef: BillListPickerFilter) => {
    const current = isPickedRecords(filterValues[filterDef.field])
      ? (filterValues[filterDef.field] as readonly ExtAppPickedRecord[])
      : [];
    try {
      const picked = await resolvedSdk.picker.selectRecords(filterDef.entityType, {
        multiple: Boolean(filterDef.multiple),
        selectedIds: current.map((r) => r.id),
      });
      if (picked && picked.length > 0) {
        setFilterValue(filterDef.field, picked);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '打开参照选择器失败';
      void resolvedSdk.ui.toast('error', msg);
    }
  };

  const renderCell = (col: BillListColumn<T>, row: T): React.ReactNode => {
    const raw = getValueByPath(row, col.field);
    if (col.render) {
      return col.render(raw, row, { getEnumLabel, metadata });
    }
    switch (col.format) {
      case 'money':
        return (
          <span className="tabular-nums">
            {formatMoney(raw, { currency: col.currency, decimals: col.decimals })}
          </span>
        );
      case 'date':
        return <span className="tabular-nums">{formatDate(raw)}</span>;
      case 'datetime':
        return <span className="tabular-nums">{formatDateTime(raw)}</span>;
      case 'status': {
        const enumLabel = raw ? getEnumLabel(col.field, raw) : undefined;
        const translated = enumLabel && enumLabel !== String(raw) ? enumLabel : undefined;
        return <BillStatusBadge status={raw ? String(raw) : ''} label={translated} />;
      }
      case 'enum':
        return <span>{getEnumLabel(col.field, raw)}</span>;
      default:
        if (raw === null || raw === undefined || raw === '') return '-';
        if (typeof raw === 'object' && 'name' in (raw as Record<string, unknown>)) {
          return String((raw as Record<string, unknown>).name ?? '-');
        }
        return String(raw);
    }
  };

  const renderFilterControl = (def: BillListFilterDef) => {
    const label = getFieldLabel(def.field, def.label);
    const val = filterValues[def.field];

    if (def.type === 'text') {
      return (
        <input
          key={def.field}
          type="text"
          value={typeof val === 'string' ? val : ''}
          onChange={(e) => setFilterValue(def.field, e.target.value)}
          placeholder={def.placeholder || `按${label}筛选`}
          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
      );
    }

    if (def.type === 'select') {
      const options = def.options ?? fieldEnumOptionsMap.get(def.field) ?? [];
      return (
        <select
          key={def.field}
          value={typeof val === 'string' ? val : ''}
          onChange={(e) => setFilterValue(def.field, e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
        >
          <option value="">{def.placeholder || `全部${label}`}</option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (def.type === 'date') {
      return (
        <label key={def.field} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>{label}</span>
          <input
            type="date"
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => setFilterValue(def.field, e.target.value)}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </label>
      );
    }

    if (def.type === 'dateRange') {
      const range = Array.isArray(val) && typeof val[0] === 'string' ? (val as [string, string]) : ['', ''];
      return (
        <div key={def.field} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <span>{label}</span>
          <input
            type="date"
            value={range[0]}
            onChange={(e) => setFilterValue(def.field, [e.target.value, range[1]])}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
          <span>~</span>
          <input
            type="date"
            value={range[1]}
            onChange={(e) => setFilterValue(def.field, [range[0], e.target.value])}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      );
    }

    // picker 参照筛选
    const selected = isPickedRecords(val) ? val : [];
    const summary =
      selected.length === 0
        ? def.placeholder || `选择${label}`
        : selected.length === 1
          ? selected[0].name || selected[0].id
          : `${selected[0].name || selected[0].id} 等 ${selected.length} 项`;

    return (
      <div key={def.field} className="inline-flex items-center">
        <button
          type="button"
          onClick={() => void handleOpenPicker(def)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors ${
            selected.length > 0
              ? 'border-primary/40 bg-primary/5 text-primary'
              : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <span className="max-w-[160px] truncate">{summary}</span>
        </button>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => setFilterValue(def.field, undefined)}
            aria-label={`清除${label}`}
            className="ml-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {/* 状态页签 */}
      {statusTabs && statusTabs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-b border-border pb-2">
          {statusTabs.map((tab) => {
            const isActive = activeStatus === tab.value;
            return (
              <button
                key={tab.value || 'ALL'}
                type="button"
                onClick={() => setActiveStatus(tab.value)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      isActive ? 'bg-primary-foreground/20' : 'bg-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 搜索与筛选工具栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {searchFields && searchFields.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 w-56 rounded-md border border-border bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  aria-label="清空搜索词"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {(filters ?? []).map(renderFilterControl)}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重置</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
          {toolbarExtra}
        </div>
      </div>

      {/* 错误提示 */}
      {Boolean(error) && (
        <ErrorBanner error={error} title="列表数据加载失败" onRetry={() => void reload()} />
      )}

      {/* 表格主体 */}
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-muted-foreground">
                {columns.map((col) => {
                  const alignClass =
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left';
                  const activeSort = sorts[0]?.field === col.field ? sorts[0] : null;
                  const label = getFieldLabel(col.field, col.label);

                  return (
                    <th
                      key={col.field}
                      style={col.width ? { width: col.width } : undefined}
                      className={`whitespace-nowrap px-3.5 py-2.5 font-medium ${alignClass}`}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.field)}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          <span>{label}</span>
                          {activeSort ? (
                            activeSort.desc ? (
                              <ArrowDown className="h-3 w-3 text-primary" />
                            ) : (
                              <ArrowUp className="h-3 w-3 text-primary" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  );
                })}
                {hasActionsCol && (
                  <th className="whitespace-nowrap px-3.5 py-2.5 text-right font-medium">操作</th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (hasActionsCol ? 1 : 0)}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>正在加载数据...</span>
                    </span>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (hasActionsCol ? 1 : 0)}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    <div className="flex flex-col items-center gap-1.5">
                      <Inbox className="h-6 w-6 opacity-50" />
                      <span>{emptyText}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => {
                  const rowKey = row.id ?? `row-${idx}`;
                  const resolvedActions =
                    typeof rowActions === 'function' ? rowActions(row) : (rowActions ?? []);
                  const visibleActions = resolvedActions.filter((a) => !a.hidden?.(row));

                  return (
                    <tr
                      key={rowKey}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`transition-colors ${
                        onRowClick ? 'cursor-pointer hover:bg-muted/40' : 'hover:bg-muted/20'
                      }`}
                    >
                      {columns.map((col) => {
                        const alignClass =
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left';
                        return (
                          <td
                            key={col.field}
                            className={`whitespace-nowrap px-3.5 py-2.5 text-foreground ${alignClass}`}
                          >
                            {renderCell(col, row)}
                          </td>
                        );
                      })}
                      {hasActionsCol && (
                        <td
                          className="whitespace-nowrap px-3.5 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            {visibleActions.map((act) => (
                              <button
                                key={act.id}
                                type="button"
                                disabled={act.disabled?.(row)}
                                onClick={() => act.onClick(row)}
                                className={`text-xs font-medium transition-colors disabled:opacity-40 ${
                                  act.variant === 'danger'
                                    ? 'text-rose-600 hover:underline dark:text-rose-400'
                                    : 'text-primary hover:underline'
                                }`}
                              >
                                {act.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 服务端分页栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-3.5 py-2 text-xs text-muted-foreground">
          <div className="tabular-nums">
            {typeof total === 'number'
              ? `共 ${total} 条记录 · 第 ${page} / ${totalPages} 页`
              : `第 ${page} 页 · 当前展示 ${items.length} 条`}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>上一页</span>
            </button>
            <button
              type="button"
              disabled={!hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              <span>下一页</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
