import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ForwardedRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Inbox, Loader2 } from 'lucide-react';
import type {
  VirtualTableAlign,
  VirtualTableColumn,
  VirtualTableHandle,
  VirtualTableProps,
} from './types';

const DEFAULT_COL_WIDTH = 140;
const SELECTION_COL_WIDTH = 44;

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function getAlignClass(align?: VirtualTableAlign): string {
  if (align === 'right') return 'justify-end text-right';
  if (align === 'center') return 'justify-center text-center';
  return 'justify-start text-left';
}

function resolveRowKey<T>(
  row: T,
  index: number,
  rowKey?: keyof T | ((row: T, index: number) => string),
): string {
  if (typeof rowKey === 'function') {
    return rowKey(row, index);
  }
  if (rowKey !== undefined) {
    const val = row[rowKey];
    if (val !== null && val !== undefined) {
      return String(val);
    }
  }
  return String(index);
}

function getDefaultCellValue<T>(row: T, key: string): ReactNode {
  const value = (row as Record<string, unknown>)[key];
  if (value === null || value === undefined || value === '') {
    return <span className="text-slate-300">-</span>;
  }
  return String(value);
}

interface ResolvedColumn<T> {
  column: VirtualTableColumn<T>;
  width: number;
  leftOffset?: number;
  rightOffset?: number;
  isLastLeftFixed: boolean;
  isFirstRightFixed: boolean;
}

interface IndeterminateCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: () => void;
}

function IndeterminateCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  ariaLabel,
  onChange,
}: IndeterminateCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={inputRef}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 accent-blue-600 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

function VirtualTableInner<T>(
  {
    columns,
    data,
    rowKey,
    height = 480,
    rowHeight = 40,
    estimateRowHeight,
    dynamicRowHeight,
    headerHeight = 40,
    overscan = 10,
    loading = false,
    emptyText = '暂无数据',
    emptyRender,
    summaryRow,
    selectable = false,
    selectedRowKeys,
    onSelectionChange,
    onRowClick,
    showStatusBar = true,
    statusBarExtra,
    className,
  }: VirtualTableProps<T>,
  ref: ForwardedRef<VirtualTableHandle>,
): ReactElement {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [internalSelectedKeys, setInternalSelectedKeys] = useState<string[]>([]);
  const [scrollShadow, setScrollShadow] = useState({ left: false, right: false });
  const scrollRafRef = useRef<number | null>(null);

  const safeRowHeight = Math.max(1, rowHeight);
  const safeOverscan = Math.max(0, Math.trunc(overscan));
  const isDynamicHeight = dynamicRowHeight ?? estimateRowHeight !== undefined;
  const hasSummary = summaryRow !== undefined;

  const isControlledSelection = selectedRowKeys !== undefined;
  const activeSelectedKeys = isControlledSelection ? selectedRowKeys : internalSelectedKeys;

  // O(1) lookup set for rendering 50,000+ virtual rows without O(N*M) scans
  const selectedKeySet = useMemo(() => new Set(activeSelectedKeys), [activeSelectedKeys]);

  // Organize columns into [leftFixed, center, rightFixed] and precompute sticky offsets
  const layout = useMemo(() => {
    const leftCols: Array<VirtualTableColumn<T>> = [];
    const centerCols: Array<VirtualTableColumn<T>> = [];
    const rightCols: Array<VirtualTableColumn<T>> = [];

    for (const col of columns) {
      if (col.fixed === 'left') {
        leftCols.push(col);
      } else if (col.fixed === 'right') {
        rightCols.push(col);
      } else {
        centerCols.push(col);
      }
    }

    let leftCursor = selectable ? SELECTION_COL_WIDTH : 0;
    const resolvedLeft: Array<ResolvedColumn<T>> = leftCols.map((col, idx) => {
      const width = col.width ?? DEFAULT_COL_WIDTH;
      const item: ResolvedColumn<T> = {
        column: col,
        width,
        leftOffset: leftCursor,
        isLastLeftFixed: idx === leftCols.length - 1,
        isFirstRightFixed: false,
      };
      leftCursor += width;
      return item;
    });

    const resolvedCenter: Array<ResolvedColumn<T>> = centerCols.map((col) => ({
      column: col,
      width: col.width ?? DEFAULT_COL_WIDTH,
      isLastLeftFixed: false,
      isFirstRightFixed: false,
    }));

    let rightCursor = 0;
    const rightOffsets = new Array<number>(rightCols.length);
    for (let i = rightCols.length - 1; i >= 0; i -= 1) {
      rightOffsets[i] = rightCursor;
      rightCursor += rightCols[i].width ?? DEFAULT_COL_WIDTH;
    }

    const resolvedRight: Array<ResolvedColumn<T>> = rightCols.map((col, idx) => ({
      column: col,
      width: col.width ?? DEFAULT_COL_WIDTH,
      rightOffset: rightOffsets[idx],
      isLastLeftFixed: false,
      isFirstRightFixed: idx === 0,
    }));

    const totalWidth =
      leftCursor +
      resolvedCenter.reduce((sum, item) => sum + item.width, 0) +
      rightCursor;

    return {
      left: resolvedLeft,
      center: resolvedCenter,
      right: resolvedRight,
      selectionIsLastLeftFixed: selectable && resolvedLeft.length === 0,
      totalWidth,
    };
  }, [columns, selectable]);

  const estimateSize = useCallback(
    (index: number): number => {
      if (typeof estimateRowHeight === 'function') {
        const row = data[index];
        if (row !== undefined) {
          const estimated = estimateRowHeight(index, row);
          if (Number.isFinite(estimated) && estimated > 0) {
            return estimated;
          }
        }
        return safeRowHeight;
      }
      if (
        typeof estimateRowHeight === 'number' &&
        Number.isFinite(estimateRowHeight) &&
        estimateRowHeight > 0
      ) {
        return estimateRowHeight;
      }
      return safeRowHeight;
    },
    [data, estimateRowHeight, safeRowHeight],
  );

  const getItemKey = useCallback(
    (index: number): string => {
      const row = data[index];
      if (row === undefined) return String(index);
      return resolveRowKey(row, index, rowKey);
    },
    [data, rowKey],
  );

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: data.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize,
    overscan: safeOverscan,
    getItemKey,
    scrollPaddingStart: 0,
    scrollPaddingEnd: headerHeight + (hasSummary ? safeRowHeight : 0),
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, safeRowHeight, isDynamicHeight, estimateRowHeight]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex(index, options) {
        if (data.length === 0) return;
        const clampedIndex = Math.max(0, Math.min(data.length - 1, Math.trunc(index)));
        rowVirtualizer.scrollToIndex(clampedIndex, options);
      },
      scrollToOffset(offset, options) {
        rowVirtualizer.scrollToOffset(Math.max(0, offset), options);
      },
    }),
    [data.length, rowVirtualizer],
  );

  // Sync horizontal scroll edge shadows for left/right fixed columns
  const syncScrollShadow = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nextLeft = el.scrollLeft > 1;
    const nextRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setScrollShadow((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight },
    );
  }, []);

  const handleContainerScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      syncScrollShadow();
    });
  }, [syncScrollShadow]);

  useEffect(() => {
    syncScrollShadow();
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncScrollShadow();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [syncScrollShadow, layout.totalWidth, height]);

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalVirtualHeight = rowVirtualizer.getTotalSize();

  // Selection stats against current dataset
  const selectionSummary = useMemo(() => {
    if (!selectable || data.length === 0 || selectedKeySet.size === 0) {
      return { selectedInData: 0, allSelected: false, indeterminate: false };
    }
    let selectedInData = 0;
    for (let i = 0; i < data.length; i += 1) {
      if (selectedKeySet.has(resolveRowKey(data[i], i, rowKey))) {
        selectedInData += 1;
      }
    }
    return {
      selectedInData,
      allSelected: selectedInData === data.length,
      indeterminate: selectedInData > 0 && selectedInData < data.length,
    };
  }, [selectable, data, rowKey, selectedKeySet]);

  const emitSelection = useCallback(
    (nextKeys: string[], nextRows: T[]) => {
      if (!isControlledSelection) {
        setInternalSelectedKeys(nextKeys);
      }
      onSelectionChange?.(nextKeys, nextRows);
    },
    [isControlledSelection, onSelectionChange],
  );

  const handleToggleAll = useCallback(() => {
    if (selectionSummary.allSelected) {
      emitSelection([], []);
      return;
    }
    const allKeys: string[] = new Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      allKeys[i] = resolveRowKey(data[i], i, rowKey);
    }
    emitSelection(allKeys, [...data]);
  }, [selectionSummary.allSelected, data, rowKey, emitSelection]);

  const handleToggleRow = useCallback(
    (targetKey: string) => {
      const nextSet = new Set(selectedKeySet);
      if (nextSet.has(targetKey)) {
        nextSet.delete(targetKey);
      } else {
        nextSet.add(targetKey);
      }
      const nextKeys: string[] = [];
      const nextRows: T[] = [];
      for (let i = 0; i < data.length; i += 1) {
        const key = resolveRowKey(data[i], i, rowKey);
        if (nextSet.has(key)) {
          nextKeys.push(key);
          nextRows.push(data[i]);
        }
      }
      emitSelection(nextKeys, nextRows);
    },
    [selectedKeySet, data, rowKey, emitSelection],
  );

  const handleClearSelection = useCallback(() => {
    emitSelection([], []);
  }, [emitSelection]);

  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  const leftShadowClass = scrollShadow.left
    ? 'shadow-[4px_0_8px_-2px_rgba(15,23,42,0.08)] border-r border-slate-200'
    : 'border-r border-slate-100';
  const rightShadowClass = scrollShadow.right
    ? 'shadow-[-4px_0_8px_-2px_rgba(15,23,42,0.08)] border-l border-slate-200'
    : 'border-l border-slate-100';

  const renderHeaderCell = (item: ResolvedColumn<T>) => {
    const isFixed = item.column.fixed !== undefined;
    return (
      <div
        key={item.column.key}
        role="columnheader"
        style={{
          width: item.width,
          minWidth: item.width,
          left: item.leftOffset,
          right: item.rightOffset,
        }}
        className={cx(
          'flex h-full shrink-0 items-center px-3 select-none',
          getAlignClass(item.column.align),
          isFixed && 'sticky z-30 bg-slate-50',
          item.isLastLeftFixed && leftShadowClass,
          item.isFirstRightFixed && rightShadowClass,
        )}
      >
        <span className="truncate">{item.column.title}</span>
      </div>
    );
  };

  const renderBodyCell = (
    item: ResolvedColumn<T>,
    row: T,
    rowIndex: number,
    stickyBgClass: string,
  ) => {
    const isFixed = item.column.fixed !== undefined;
    const content = item.column.render
      ? item.column.render(row, rowIndex)
      : getDefaultCellValue(row, item.column.key);
    const shouldEllipsis = item.column.ellipsis !== false;

    return (
      <div
        key={item.column.key}
        role="cell"
        style={{
          width: item.width,
          minWidth: item.width,
          left: item.leftOffset,
          right: item.rightOffset,
        }}
        className={cx(
          'flex shrink-0 items-center px-3',
          isDynamicHeight && 'py-2',
          getAlignClass(item.column.align),
          isFixed && cx('sticky z-10', stickyBgClass),
          item.isLastLeftFixed && leftShadowClass,
          item.isFirstRightFixed && rightShadowClass,
        )}
      >
        {shouldEllipsis ? (
          <div className="min-w-0 max-w-full truncate">{content}</div>
        ) : (
          <div className="min-w-0 max-w-full break-words">{content}</div>
        )}
      </div>
    );
  };

  const renderSummaryCell = (item: ResolvedColumn<T>) => {
    const isFixed = item.column.fixed !== undefined;
    const content = summaryRow?.[item.column.key];
    return (
      <div
        key={item.column.key}
        role="cell"
        style={{
          width: item.width,
          minWidth: item.width,
          left: item.leftOffset,
          right: item.rightOffset,
        }}
        className={cx(
          'flex h-full shrink-0 items-center px-3',
          getAlignClass(item.column.align),
          isFixed && 'sticky z-30 bg-slate-50',
          item.isLastLeftFixed && leftShadowClass,
          item.isFirstRightFixed && rightShadowClass,
        )}
      >
        <div className="min-w-0 max-w-full truncate">{content ?? null}</div>
      </div>
    );
  };

  return (
    <div
      className={cx(
        'flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {/* Scroll viewport wrapper (anchors viewport-centered empty / loading overlays) */}
      <div className="relative min-w-0" style={{ height: resolvedHeight }}>
        <div
          ref={scrollContainerRef}
          onScroll={handleContainerScroll}
          role="table"
          aria-rowcount={data.length}
          aria-busy={loading}
          className="h-full w-full overflow-auto"
        >
          <div
            className="flex min-h-full flex-col"
            style={{ width: layout.totalWidth, minWidth: '100%' }}
          >
            {/* Sticky Header */}
            <div
              role="row"
              style={{ height: headerHeight }}
              className="sticky top-0 z-20 flex shrink-0 items-center border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600"
            >
              {selectable && (
                <div
                  role="columnheader"
                  style={{ width: SELECTION_COL_WIDTH, minWidth: SELECTION_COL_WIDTH, left: 0 }}
                  className={cx(
                    'sticky z-30 flex h-full shrink-0 items-center justify-center bg-slate-50',
                    layout.selectionIsLastLeftFixed && leftShadowClass,
                  )}
                >
                  <IndeterminateCheckbox
                    checked={selectionSummary.allSelected}
                    indeterminate={selectionSummary.indeterminate}
                    disabled={data.length === 0}
                    ariaLabel="全选当前数据"
                    onChange={handleToggleAll}
                  />
                </div>
              )}

              {layout.left.map(renderHeaderCell)}
              {layout.center.map(renderHeaderCell)}
              <div className="min-w-0 flex-1" aria-hidden="true" />
              {layout.right.map(renderHeaderCell)}
            </div>

            {/* Virtualized Body (@tanstack/react-virtual) */}
            <div
              role="rowgroup"
              className="relative flex-1"
              style={{ minHeight: data.length > 0 ? totalVirtualHeight : undefined }}
            >
              {virtualRows.map((virtualRow) => {
                const rowIndex = virtualRow.index;
                const row = data[rowIndex];
                if (row === undefined) return null;

                const key = resolveRowKey(row, rowIndex, rowKey);
                const isSelected = selectable && selectedKeySet.has(key);
                const isEven = rowIndex % 2 === 1;

                // Opaque backgrounds prevent underlying scrolled cells from bleeding through fixed columns
                const rowBgClass = isSelected
                  ? 'bg-blue-50 hover:bg-blue-100'
                  : isEven
                    ? 'bg-slate-50/60 hover:bg-slate-100'
                    : 'bg-white hover:bg-slate-50';
                const stickyBgClass = isSelected
                  ? 'bg-blue-50 group-hover:bg-blue-100'
                  : isEven
                    ? 'bg-slate-50 group-hover:bg-slate-100'
                    : 'bg-white group-hover:bg-slate-50';

                return (
                  <div
                    key={key}
                    ref={isDynamicHeight ? rowVirtualizer.measureElement : undefined}
                    data-index={rowIndex}
                    role="row"
                    aria-rowindex={rowIndex + 1}
                    aria-selected={selectable ? isSelected : undefined}
                    onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                    style={{
                      position: 'absolute',
                      top: virtualRow.start,
                      left: 0,
                      width: '100%',
                      height: isDynamicHeight ? undefined : virtualRow.size,
                      minHeight: isDynamicHeight ? estimateSize(rowIndex) : undefined,
                    }}
                    className={cx(
                      'group flex items-stretch border-b border-slate-100 text-sm text-slate-800',
                      rowBgClass,
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {selectable && (
                      <div
                        role="cell"
                        style={{
                          width: SELECTION_COL_WIDTH,
                          minWidth: SELECTION_COL_WIDTH,
                          left: 0,
                        }}
                        className={cx(
                          'sticky z-10 flex shrink-0 items-center justify-center',
                          stickyBgClass,
                          layout.selectionIsLastLeftFixed && leftShadowClass,
                        )}
                      >
                        <IndeterminateCheckbox
                          checked={isSelected}
                          ariaLabel={`选择第 ${rowIndex + 1} 行`}
                          onChange={() => handleToggleRow(key)}
                        />
                      </div>
                    )}

                    {layout.left.map((item) => renderBodyCell(item, row, rowIndex, stickyBgClass))}
                    {layout.center.map((item) =>
                      renderBodyCell(item, row, rowIndex, stickyBgClass),
                    )}
                    <div className="min-w-0 flex-1" aria-hidden="true" />
                    {layout.right.map((item) => renderBodyCell(item, row, rowIndex, stickyBgClass))}
                  </div>
                );
              })}
            </div>

            {/* Sticky Bottom Summary Row */}
            {hasSummary && (
              <div
                role="row"
                style={{ height: safeRowHeight }}
                className="sticky bottom-0 z-20 flex shrink-0 items-center border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900"
              >
                {selectable && (
                  <div
                    role="cell"
                    style={{ width: SELECTION_COL_WIDTH, minWidth: SELECTION_COL_WIDTH, left: 0 }}
                    className={cx(
                      'sticky z-30 flex h-full shrink-0 items-center justify-center bg-slate-50',
                      layout.selectionIsLastLeftFixed && leftShadowClass,
                    )}
                  />
                )}
                {layout.left.map(renderSummaryCell)}
                {layout.center.map(renderSummaryCell)}
                <div className="min-w-0 flex-1" aria-hidden="true" />
                {layout.right.map(renderSummaryCell)}
              </div>
            )}
          </div>
        </div>

        {/* Viewport-centered Empty State */}
        {!loading && data.length === 0 && (
          <div
            style={{ top: headerHeight, bottom: hasSummary ? safeRowHeight : 0 }}
            className="pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center"
          >
            <div className="pointer-events-auto flex flex-col items-center justify-center gap-2 text-slate-400">
              {emptyRender ?? (
                <>
                  <Inbox className="h-8 w-8 stroke-[1.5] text-slate-300" />
                  <span className="text-sm">{emptyText}</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Viewport-centered Loading Overlay */}
        {loading && (
          <div
            style={{ top: headerHeight }}
            className="absolute inset-x-0 bottom-0 z-40 flex items-center justify-center bg-white/75 backdrop-blur-[1px]"
          >
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>数据加载中...</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      {showStatusBar && (
        <div className="flex items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              共 <strong className="font-medium text-slate-700">{data.length.toLocaleString()}</strong> 条
            </span>
            {selectable && (
              <>
                <span className="h-3 w-px bg-slate-200" aria-hidden="true" />
                <span>
                  已选{' '}
                  <strong className="font-medium text-blue-600">
                    {selectionSummary.selectedInData.toLocaleString()}
                  </strong>{' '}
                  条
                </span>
                {selectionSummary.selectedInData > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    清空选择
                  </button>
                )}
              </>
            )}
          </div>
          {statusBarExtra && <div className="flex items-center gap-2">{statusBarExtra}</div>}
        </div>
      )}
    </div>
  );
}

export const VirtualTable = forwardRef(VirtualTableInner) as <T>(
  props: VirtualTableProps<T> & { ref?: Ref<VirtualTableHandle> },
) => ReactElement;
