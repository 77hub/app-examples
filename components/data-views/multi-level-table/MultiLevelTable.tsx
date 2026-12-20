import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Inbox, Loader2 } from 'lucide-react';
import { buildHeaderRows, formatMultiLevelNumber } from './header-layout';
import type {
  HeaderCellMeta,
  LeafColumnMeta,
  MultiLevelAlign,
  MultiLevelTableProps,
} from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function getTextAlignClass(align: MultiLevelAlign): string {
  if (align === 'right') return 'text-right';
  if (align === 'center') return 'text-center';
  return 'text-left';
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

function renderDefaultCell<T>(leaf: LeafColumnMeta<T>, row: T): ReactNode {
  const rawValue = (row as Record<string, unknown>)[leaf.column.key];

  if (leaf.column.numeric || leaf.column.numberFormat !== undefined) {
    const formatted = formatMultiLevelNumber(rawValue, leaf.column.numberFormat);
    if (formatted.isEmpty) {
      return <span className="text-slate-300">{formatted.text}</span>;
    }
    const isNegativeRed = Boolean(leaf.column.numberFormat?.negativeRed && formatted.isNegative);
    return (
      <span className={cx('tabular-nums', isNegativeRed && 'text-rose-600')}>
        {formatted.text}
      </span>
    );
  }

  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return <span className="text-slate-300">-</span>;
  }
  return String(rawValue);
}

export function MultiLevelTable<T>({
  columns,
  data,
  rowKey,
  height = 520,
  rowHeight = 38,
  headerRowHeight = 36,
  virtualThreshold = 100,
  overscan = 10,
  summaryRow,
  bordered = true,
  striped = true,
  loading = false,
  emptyText = '暂无数据',
  emptyRender,
  onRowClick,
  rowClassName,
  className,
}: MultiLevelTableProps<T>) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrolledLeft, setScrolledLeft] = useState(false);
  const scrollRafRef = useRef<number | null>(null);

  const safeRowHeight = Math.max(24, rowHeight);
  const safeHeaderRowHeight = Math.max(24, headerRowHeight);
  const safeOverscan = Math.max(0, Math.trunc(overscan));
  const safeVirtualThreshold = Math.max(0, Math.trunc(virtualThreshold));

  const layout = useMemo(() => buildHeaderRows(columns), [columns]);
  const totalHeaderHeight = layout.maxDepth * safeHeaderRowHeight;
  const hasSummary = summaryRow !== undefined;
  const shouldVirtualize = data.length > safeVirtualThreshold;

  const getItemKey = useCallback(
    (index: number): string => {
      const row = data[index];
      if (row === undefined) return String(index);
      return resolveRowKey(row, index, rowKey);
    },
    [data, rowKey],
  );

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: shouldVirtualize ? data.length : 0,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => safeRowHeight,
    overscan: safeOverscan,
    getItemKey,
    scrollPaddingStart: 0,
    scrollPaddingEnd: totalHeaderHeight + (hasSummary ? safeRowHeight : 0),
  });

  useEffect(() => {
    if (shouldVirtualize) {
      rowVirtualizer.measure();
    }
  }, [rowVirtualizer, shouldVirtualize, safeRowHeight]);

  const syncScrollShadow = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nextScrolledLeft = el.scrollLeft > 1;
    setScrolledLeft((prev) => (prev === nextScrolledLeft ? prev : nextScrolledLeft));
  }, []);

  const handleScroll = useCallback(() => {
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

  const virtualItems = shouldVirtualize ? rowVirtualizer.getVirtualItems() : [];
  const totalVirtualSize = shouldVirtualize ? rowVirtualizer.getTotalSize() : 0;
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? Math.max(0, totalVirtualSize - virtualItems[virtualItems.length - 1].end)
      : 0;

  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;
  const leafCount = layout.leafColumns.length;

  const borderRightClass = bordered ? 'border-r border-slate-200 last:border-r-0' : '';
  const fixedEdgeClass = scrolledLeft
    ? 'shadow-[4px_0_8px_-2px_rgba(15,23,42,0.08)] border-r border-slate-300'
    : 'border-r border-slate-200';

  const renderHeaderCell = (cell: HeaderCellMeta<T>) => {
    const isFixed = cell.fixed === 'left';
    return (
      <th
        key={`${cell.depth}-${cell.colStart}-${cell.key}`}
        colSpan={cell.colSpan}
        rowSpan={cell.rowSpan}
        style={{
          position: 'sticky',
          top: cell.depth * safeHeaderRowHeight,
          left: cell.leftOffset,
          zIndex: isFixed ? 30 : 20,
          height: cell.rowSpan * safeHeaderRowHeight,
        }}
        className={cx(
          'box-border border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 select-none',
          getTextAlignClass(cell.align),
          !cell.isLastLeftFixed && borderRightClass,
          cell.isLastLeftFixed && fixedEdgeClass,
          cell.column.headerClassName,
        )}
      >
        <div className="truncate">{cell.title}</div>
      </th>
    );
  };

  const renderDataRow = (row: T, rowIndex: number) => {
    const key = resolveRowKey(row, rowIndex, rowKey);
    const isEven = striped && rowIndex % 2 === 1;
    const customRowClass = rowClassName?.(row, rowIndex);

    // Opaque sticky backgrounds avoid scrolled cells bleeding beneath frozen columns
    const rowBgClass = isEven
      ? 'bg-slate-50/70 hover:bg-blue-50/40'
      : 'bg-white hover:bg-blue-50/40';
    const stickyBgClass = isEven
      ? 'bg-slate-50 group-hover:bg-blue-50'
      : 'bg-white group-hover:bg-blue-50';

    return (
      <tr
        key={key}
        onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
        style={{ height: safeRowHeight }}
        className={cx(
          'group text-sm text-slate-800 transition-colors',
          rowBgClass,
          onRowClick && 'cursor-pointer',
          customRowClass,
        )}
      >
        {layout.leafColumns.map((leaf) => {
          const isFixed = leaf.fixed === 'left';
          const shouldEllipsis = leaf.column.ellipsis !== false;
          const cellContent = leaf.column.render
            ? leaf.column.render(row, rowIndex)
            : renderDefaultCell(leaf, row);
          const customCellClass =
            typeof leaf.column.cellClassName === 'function'
              ? leaf.column.cellClassName(row, rowIndex)
              : leaf.column.cellClassName;

          return (
            <td
              key={leaf.column.key}
              style={{
                position: isFixed ? 'sticky' : undefined,
                left: leaf.leftOffset,
                zIndex: isFixed ? 10 : undefined,
              }}
              className={cx(
                'box-border border-b border-slate-100 px-3 py-1.5 align-middle',
                getTextAlignClass(leaf.align),
                (leaf.column.numeric || leaf.column.numberFormat !== undefined) && 'tabular-nums',
                isFixed && stickyBgClass,
                !leaf.isLastLeftFixed && (bordered ? 'border-r border-slate-100 last:border-r-0' : ''),
                leaf.isLastLeftFixed && fixedEdgeClass,
                customCellClass,
              )}
            >
              {shouldEllipsis ? (
                <div className="truncate">{cellContent}</div>
              ) : (
                cellContent
              )}
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div
      className={cx(
        'flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      <div className="relative min-w-0" style={{ height: resolvedHeight }}>
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          aria-busy={loading}
          className="h-full w-full overflow-auto"
        >
          <table
            style={{
              width: layout.totalWidth,
              minWidth: '100%',
              borderCollapse: 'separate',
              borderSpacing: 0,
            }}
            className="table-fixed"
          >
            <colgroup>
              {layout.leafColumns.map((leaf) => (
                <col key={leaf.column.key} style={{ width: leaf.width }} />
              ))}
            </colgroup>

            <thead>
              {layout.rows.map((headerRow, depth) => (
                <tr key={depth} style={{ height: safeHeaderRowHeight }}>
                  {headerRow.map(renderHeaderCell)}
                </tr>
              ))}
            </thead>

            <tbody>
              {shouldVirtualize ? (
                <>
                  {paddingTop > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={Math.max(1, leafCount)}
                        style={{ height: paddingTop, padding: 0, border: 0 }}
                      />
                    </tr>
                  )}
                  {virtualItems.map((virtualRow) => {
                    const row = data[virtualRow.index];
                    if (row === undefined) return null;
                    return renderDataRow(row, virtualRow.index);
                  })}
                  {paddingBottom > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={Math.max(1, leafCount)}
                        style={{ height: paddingBottom, padding: 0, border: 0 }}
                      />
                    </tr>
                  )}
                </>
              ) : (
                data.map((row, rowIndex) => renderDataRow(row, rowIndex))
              )}
            </tbody>

            {hasSummary && (
              <tfoot>
                <tr style={{ height: safeRowHeight }}>
                  {layout.leafColumns.map((leaf) => {
                    const isFixed = leaf.fixed === 'left';
                    const content = summaryRow?.[leaf.column.key];
                    return (
                      <td
                        key={leaf.column.key}
                        style={{
                          position: 'sticky',
                          bottom: 0,
                          left: leaf.leftOffset,
                          zIndex: isFixed ? 30 : 20,
                        }}
                        className={cx(
                          'box-border border-t border-slate-200 bg-slate-50 px-3 py-1.5 align-middle text-sm font-semibold text-slate-900',
                          getTextAlignClass(leaf.align),
                          (leaf.column.numeric || leaf.column.numberFormat !== undefined) &&
                            'tabular-nums',
                          !leaf.isLastLeftFixed && borderRightClass,
                          leaf.isLastLeftFixed && fixedEdgeClass,
                        )}
                      >
                        <div className="truncate">{content ?? null}</div>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Viewport-centered Empty State */}
        {!loading && data.length === 0 && (
          <div
            style={{ top: totalHeaderHeight, bottom: hasSummary ? safeRowHeight : 0 }}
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
            style={{ top: totalHeaderHeight }}
            className="absolute inset-x-0 bottom-0 z-40 flex items-center justify-center bg-white/75 backdrop-blur-[1px]"
          >
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>数据加载中...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
