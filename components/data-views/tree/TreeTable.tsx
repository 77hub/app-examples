import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { HighlightText } from '../../primitives';
import { buildTree, filterTreeByQuery, flattenVisibleTree } from './tree-utils';
import type {
  FlatTreeNode,
  FlattenedTreeNode,
  TreeTableAlign,
  TreeTableColumn,
  TreeTableProps,
} from './types';

const DEFAULT_FIRST_COL_WIDTH = 260;
const DEFAULT_COL_WIDTH = 140;

const numberFormatterCache = new Map<number, Intl.NumberFormat>();

function getNumberFormatter(decimals: number): Intl.NumberFormat {
  const clamped = Math.max(0, Math.min(8, Math.trunc(decimals)));
  let formatter = numberFormatterCache.get(clamped);
  if (!formatter) {
    formatter = new Intl.NumberFormat('zh-CN', {
      minimumFractionDigits: clamped,
      maximumFractionDigits: clamped,
    });
    numberFormatterCache.set(clamped, formatter);
  }
  return formatter;
}

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function resolveAlign<T extends FlatTreeNode>(col: TreeTableColumn<T>): TreeTableAlign {
  if (col.align !== undefined) return col.align;
  return col.numeric ? 'right' : 'left';
}

function getAlignFlexClass(align: TreeTableAlign): string {
  if (align === 'right') return 'justify-end text-right';
  if (align === 'center') return 'justify-center text-center';
  return 'justify-start text-left';
}

function renderDefaultCellValue<T extends FlatTreeNode>(
  node: T,
  col: TreeTableColumn<T>,
  highlightQuery?: string,
): ReactNode {
  const rawValue = (node as Record<string, unknown>)[col.key];
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return <span className="text-slate-300">-</span>;
  }
  if (col.numeric) {
    const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
    if (Number.isFinite(num)) {
      return (
        <span className="tabular-nums">
          {getNumberFormatter(col.decimals ?? 2).format(num)}
        </span>
      );
    }
  }
  const text = String(rawValue);
  if (highlightQuery) {
    return <HighlightText text={text} query={highlightQuery} />;
  }
  return text;
}

interface ResolvedTreeColumn<T extends FlatTreeNode> {
  column: TreeTableColumn<T>;
  index: number;
  width: number;
  align: TreeTableAlign;
  isFixedLeft: boolean;
  leftOffset?: number;
  isLastLeftFixed: boolean;
}

export function TreeTable<T extends FlatTreeNode>({
  nodes,
  columns,
  height = 520,
  rowHeight = 40,
  headerHeight = 40,
  indent = 20,
  overscan = 12,
  expandedIds,
  defaultExpandedIds,
  defaultExpandAll = false,
  onExpandedIdsChange,
  onLoadChildren,
  summaryRow,
  selectedId,
  onRowClick,
  rowClassName,
  loading = false,
  emptyText = '暂无数据',
  emptyRender,
  showStatusBar = true,
  statusBarExtra,
  searchable = false,
  searchPlaceholder = '搜索节点（支持拼音/首字母）...',
  searchQuery,
  onSearchQueryChange,
  getSearchText,
  emptySearchText = '未找到匹配节点',
  className,
}: TreeTableProps<T>) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrolledLeft, setScrolledLeft] = useState(false);
  const scrollRafRef = useRef<number | null>(null);

  const tree = useMemo(() => buildTree(nodes), [nodes]);

  // Expand state (controlled or uncontrolled)
  const isControlledExpand = expandedIds !== undefined;
  const didInitDefaultExpandRef = useRef(false);
  const [internalExpandedIds, setInternalExpandedIds] = useState<string[]>(() => {
    if (defaultExpandedIds !== undefined) {
      didInitDefaultExpandRef.current = true;
      return [...defaultExpandedIds];
    }
    if (defaultExpandAll && tree.expandableIds.length > 0) {
      didInitDefaultExpandRef.current = true;
      return [...tree.expandableIds];
    }
    return [];
  });

  useEffect(() => {
    if (
      !isControlledExpand &&
      defaultExpandAll &&
      !didInitDefaultExpandRef.current &&
      tree.expandableIds.length > 0
    ) {
      didInitDefaultExpandRef.current = true;
      setInternalExpandedIds([...tree.expandableIds]);
    }
  }, [isControlledExpand, defaultExpandAll, tree.expandableIds]);

  const activeExpandedIds = isControlledExpand ? expandedIds : internalExpandedIds;

  // Search state (controlled or uncontrolled)
  const isControlledSearch = searchQuery !== undefined;
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const activeQuery = isControlledSearch ? searchQuery : internalSearchQuery;
  const trimmedQuery = activeQuery.trim();

  const [searchCollapsedIds, setSearchCollapsedIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSearchCollapsedIds(new Set());
  }, [trimmedQuery]);

  const firstColKey = columns[0]?.key;
  const searchGetter = useCallback(
    (node: T): string => {
      if (getSearchText !== undefined) return getSearchText(node);
      if (firstColKey !== undefined) {
        const raw = (node as Record<string, unknown>)[firstColKey];
        if (raw !== null && raw !== undefined && String(raw) !== '') {
          return String(raw);
        }
      }
      return node.label ?? node.id;
    },
    [getSearchText, firstColKey],
  );

  const searchResult = useMemo(
    () => filterTreeByQuery(tree, activeQuery, searchGetter),
    [tree, activeQuery, searchGetter],
  );

  const effectiveExpandedSet = useMemo(() => {
    const next = new Set(activeExpandedIds);
    if (searchResult !== null) {
      for (const id of searchResult.autoExpandedIds) {
        if (!searchCollapsedIds.has(id)) {
          next.add(id);
        }
      }
    }
    return next;
  }, [activeExpandedIds, searchResult, searchCollapsedIds]);

  // Lazy-loading state
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());
  const loadingIdsRef = useRef<Set<string>>(new Set());

  const visibleItems = useMemo(
    () => flattenVisibleTree(tree.roots, effectiveExpandedSet, searchResult?.visibleIds ?? null),
    [tree.roots, effectiveExpandedSet, searchResult],
  );

  // Resolve column widths and leading contiguous left-fixed sticky offsets
  const layout = useMemo(() => {
    let leadingFixedCount = 0;
    while (leadingFixedCount < columns.length && columns[leadingFixedCount].fixed === 'left') {
      leadingFixedCount += 1;
    }

    let cursorX = 0;
    const resolved: ResolvedTreeColumn<T>[] = columns.map((col, idx) => {
      const width = Math.max(
        48,
        col.width ?? (idx === 0 ? DEFAULT_FIRST_COL_WIDTH : DEFAULT_COL_WIDTH),
      );
      const isFixedLeft = idx < leadingFixedCount;
      const item: ResolvedTreeColumn<T> = {
        column: col,
        index: idx,
        width,
        align: resolveAlign(col),
        isFixedLeft,
        leftOffset: isFixedLeft ? cursorX : undefined,
        isLastLeftFixed: isFixedLeft && idx === leadingFixedCount - 1,
      };
      cursorX += width;
      return item;
    });

    return {
      columns: resolved,
      totalWidth: cursorX,
    };
  }, [columns]);

  const safeRowHeight = Math.max(28, rowHeight);
  const safeOverscan = Math.max(0, Math.trunc(overscan));
  const hasSummary = summaryRow !== undefined;

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: visibleItems.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => safeRowHeight,
    overscan: safeOverscan,
    getItemKey: (index) => visibleItems[index]?.id ?? String(index),
    scrollPaddingStart: 0,
    scrollPaddingEnd: headerHeight + (hasSummary ? safeRowHeight : 0),
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, safeRowHeight]);

  // Sync horizontal scroll shadow for left-fixed column(s)
  const syncScrollShadow = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nextLeft = el.scrollLeft > 1;
    setScrolledLeft((prev) => (prev === nextLeft ? prev : nextLeft));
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

  const emitExpandedIds = useCallback(
    (nextIds: string[]) => {
      if (!isControlledExpand) {
        setInternalExpandedIds(nextIds);
      }
      onExpandedIdsChange?.(nextIds);
    },
    [isControlledExpand, onExpandedIdsChange],
  );

  const handleToggleExpand = useCallback(
    async (item: FlattenedTreeNode<T>) => {
      if (!item.hasChildren) return;
      const targetId = item.id;

      if (item.isExpanded) {
        if (searchResult !== null && searchResult.autoExpandedIds.has(targetId)) {
          setSearchCollapsedIds((prev) => {
            const next = new Set(prev);
            next.add(targetId);
            return next;
          });
        }
        if (activeExpandedIds.includes(targetId)) {
          emitExpandedIds(activeExpandedIds.filter((id) => id !== targetId));
        }
        return;
      }

      if (item.node.children.length === 0 && onLoadChildren !== undefined) {
        if (loadingIdsRef.current.has(targetId)) return;
        loadingIdsRef.current.add(targetId);
        setLoadingIds(new Set(loadingIdsRef.current));
        try {
          await onLoadChildren(item.data);
        } finally {
          loadingIdsRef.current.delete(targetId);
          setLoadingIds(new Set(loadingIdsRef.current));
        }
      }

      if (searchCollapsedIds.has(targetId)) {
        setSearchCollapsedIds((prev) => {
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
      }
      if (!activeExpandedIds.includes(targetId)) {
        emitExpandedIds([...activeExpandedIds, targetId]);
      }
    },
    [activeExpandedIds, emitExpandedIds, onLoadChildren, searchCollapsedIds, searchResult],
  );

  const handleSearchChange = useCallback(
    (nextValue: string) => {
      if (!isControlledSearch) {
        setInternalSearchQuery(nextValue);
      }
      onSearchQueryChange?.(nextValue);
    },
    [isControlledSearch, onSearchQueryChange],
  );

  const loadedExpandableIds = useMemo(() => {
    const ids: string[] = [];
    for (const [id, treeNode] of tree.nodeMap) {
      if (treeNode.children.length > 0) {
        ids.push(id);
      }
    }
    return ids;
  }, [tree.nodeMap]);

  const handleExpandAll = useCallback(() => {
    emitExpandedIds(loadedExpandableIds);
  }, [emitExpandedIds, loadedExpandableIds]);

  const handleCollapseAll = useCallback(() => {
    emitExpandedIds([]);
  }, [emitExpandedIds]);

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalVirtualHeight = rowVirtualizer.getTotalSize();
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  const leftShadowClass = scrolledLeft
    ? 'shadow-[4px_0_8px_-2px_rgba(15,23,42,0.08)] border-r border-slate-200'
    : 'border-r border-slate-100';

  return (
    <div
      className={cx(
        'flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {searchable && (
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
          <div className="relative flex min-w-0 max-w-sm flex-1 items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={activeQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {activeQuery !== '' && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => handleSearchChange('')}
                className="absolute right-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {searchResult !== null && (
            <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
              命中 {searchResult.matchedIds.size} 项
            </span>
          )}
        </div>
      )}

      <div className="relative min-w-0" style={{ height: resolvedHeight }}>
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          role="treegrid"
          aria-rowcount={visibleItems.length}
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
              {layout.columns.map((colMeta) => (
                <div
                  key={colMeta.column.key}
                  role="columnheader"
                  style={{
                    width: colMeta.width,
                    minWidth: colMeta.width,
                    left: colMeta.leftOffset,
                  }}
                  className={cx(
                    'flex h-full shrink-0 items-center px-3 select-none',
                    getAlignFlexClass(colMeta.align),
                    colMeta.isFixedLeft && 'sticky z-30 bg-slate-50',
                    colMeta.isLastLeftFixed && leftShadowClass,
                  )}
                >
                  <span className="truncate">{colMeta.column.title}</span>
                </div>
              ))}
              <div className="min-w-0 flex-1" aria-hidden="true" />
            </div>

            {/* Virtualized Tree Rows */}
            <div
              role="rowgroup"
              className="relative flex-1"
              style={{ minHeight: visibleItems.length > 0 ? totalVirtualHeight : undefined }}
            >
              {virtualRows.map((virtualRow) => {
                const rowIndex = virtualRow.index;
                const item = visibleItems[rowIndex];
                if (item === undefined) return null;

                const isSelected = selectedId !== undefined && selectedId !== null && selectedId === item.id;
                const isMatched = searchResult?.matchedIds.has(item.id) ?? false;
                const isLoadingNode = loadingIds.has(item.id);
                const isEven = rowIndex % 2 === 1;
                const rowMeta = {
                  depth: item.depth,
                  hasChildren: item.hasChildren,
                  isExpanded: item.isExpanded,
                  index: rowIndex,
                  isMatched,
                  query: trimmedQuery,
                };
                const customRowClass = rowClassName?.(item.data, rowMeta);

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
                    key={item.id}
                    role="row"
                    aria-level={item.depth + 1}
                    aria-expanded={item.hasChildren ? item.isExpanded : undefined}
                    aria-selected={isSelected || undefined}
                    onClick={onRowClick ? () => onRowClick(item.data, rowMeta) : undefined}
                    style={{
                      position: 'absolute',
                      top: virtualRow.start,
                      left: 0,
                      width: '100%',
                      height: virtualRow.size,
                    }}
                    className={cx(
                      'group flex items-stretch border-b border-slate-100 text-sm text-slate-800',
                      rowBgClass,
                      onRowClick && 'cursor-pointer',
                      customRowClass,
                    )}
                  >
                    {layout.columns.map((colMeta) => {
                      const col = colMeta.column;
                      const isTreeCol = colMeta.index === 0;
                      const shouldEllipsis = col.ellipsis !== false;
                      const content = col.render
                        ? col.render(item.data, rowMeta)
                        : renderDefaultCellValue(
                            item.data,
                            col,
                            trimmedQuery !== '' && isMatched ? trimmedQuery : undefined,
                          );

                      return (
                        <div
                          key={col.key}
                          role="gridcell"
                          style={{
                            width: colMeta.width,
                            minWidth: colMeta.width,
                            left: colMeta.leftOffset,
                            paddingLeft: isTreeCol ? 10 + item.depth * indent : undefined,
                          }}
                          className={cx(
                            'flex shrink-0 items-center px-3',
                            isTreeCol ? 'justify-start text-left' : getAlignFlexClass(colMeta.align),
                            col.numeric && 'tabular-nums',
                            colMeta.isFixedLeft && cx('sticky z-10', stickyBgClass),
                            colMeta.isLastLeftFixed && leftShadowClass,
                          )}
                        >
                          {isTreeCol && (
                            <span className="mr-1.5 flex shrink-0 items-center">
                              {item.hasChildren ? (
                                <button
                                  type="button"
                                  aria-label={item.isExpanded ? '收起子节点' : '展开子节点'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleExpand(item);
                                  }}
                                  className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-200/80 hover:text-slate-700"
                                >
                                  {isLoadingNode ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                  ) : (
                                    <ChevronRight
                                      className={cx(
                                        'h-3.5 w-3.5 transition-transform duration-150',
                                        item.isExpanded && 'rotate-90',
                                      )}
                                    />
                                  )}
                                </button>
                              ) : (
                                <span className="inline-block h-5 w-5" aria-hidden="true" />
                              )}
                            </span>
                          )}

                          {shouldEllipsis ? (
                            <div className="min-w-0 flex-1 truncate">{content}</div>
                          ) : (
                            <div className="min-w-0 flex-1">{content}</div>
                          )}
                        </div>
                      );
                    })}
                    <div className="min-w-0 flex-1" aria-hidden="true" />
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
                {layout.columns.map((colMeta) => {
                  const content = summaryRow?.[colMeta.column.key];
                  return (
                    <div
                      key={colMeta.column.key}
                      role="gridcell"
                      style={{
                        width: colMeta.width,
                        minWidth: colMeta.width,
                        left: colMeta.leftOffset,
                      }}
                      className={cx(
                        'flex h-full shrink-0 items-center px-3',
                        getAlignFlexClass(colMeta.align),
                        colMeta.column.numeric && 'tabular-nums',
                        colMeta.isFixedLeft && 'sticky z-30 bg-slate-50',
                        colMeta.isLastLeftFixed && leftShadowClass,
                      )}
                    >
                      <div className="min-w-0 max-w-full truncate">{content ?? null}</div>
                    </div>
                  );
                })}
                <div className="min-w-0 flex-1" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>

        {/* Viewport-centered Empty State */}
        {!loading && visibleItems.length === 0 && (
          <div
            style={{ top: headerHeight, bottom: hasSummary ? safeRowHeight : 0 }}
            className="pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center"
          >
            <div className="pointer-events-auto flex flex-col items-center justify-center gap-2 text-slate-400">
              {emptyRender ?? (
                <>
                  <Inbox className="h-8 w-8 stroke-[1.5] text-slate-300" />
                  <span className="text-sm">
                    {trimmedQuery !== '' ? emptySearchText : emptyText}
                  </span>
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
              显示{' '}
              <strong className="font-medium text-slate-700 tabular-nums">
                {visibleItems.length.toLocaleString()}
              </strong>{' '}
              / 共{' '}
              <strong className="font-medium text-slate-700 tabular-nums">
                {tree.nodeMap.size.toLocaleString()}
              </strong>{' '}
              个节点
            </span>
            {loadedExpandableIds.length > 0 && (
              <>
                <span className="h-3 w-px bg-slate-200" aria-hidden="true" />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    全部展开
                  </button>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="text-slate-600 hover:text-slate-800 hover:underline"
                  >
                    全部收起
                  </button>
                </div>
              </>
            )}
          </div>
          {statusBarExtra && <div className="flex items-center gap-2">{statusBarExtra}</div>}
        </div>
      )}
    </div>
  );
}
