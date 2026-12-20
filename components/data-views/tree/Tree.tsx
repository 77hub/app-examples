import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { HighlightText } from '../../primitives';
import {
  buildTree,
  computeCheckVisualMap,
  filterTreeByQuery,
  flattenVisibleTree,
  toggleTreeNodeCheck,
} from './tree-utils';
import type {
  FlatTreeNode,
  FlattenedTreeNode,
  TreeCheckVisualState,
  TreeProps,
} from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function defaultGetLabel<T extends FlatTreeNode>(node: T): string {
  return node.label ?? node.id;
}

interface TreeCheckboxProps {
  state: TreeCheckVisualState;
  disabled?: boolean;
  ariaLabel: string;
  onChange: () => void;
}

function TreeCheckbox({ state, disabled = false, ariaLabel, onChange }: TreeCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = state === 'indeterminate';
    }
  }, [state]);

  return (
    <input
      ref={inputRef}
      type="checkbox"
      checked={state === 'checked'}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 accent-blue-600 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

export function Tree<T extends FlatTreeNode>({
  nodes,
  getLabel,
  getSearchText,
  renderLabel,
  renderIcon,
  renderExtra,
  showIcon = true,
  height = 480,
  itemHeight = 34,
  indent = 20,
  overscan = 12,
  expandedIds,
  defaultExpandedIds,
  defaultExpandAll = false,
  onExpandedIdsChange,
  selectionMode = 'single',
  selectedId,
  defaultSelectedId = null,
  onSelect,
  checkedIds,
  defaultCheckedIds,
  checkStrictly = false,
  onCheckedIdsChange,
  searchable = true,
  searchPlaceholder = '搜索节点...',
  searchQuery,
  onSearchQueryChange,
  onLoadChildren,
  emptyText = '暂无数据',
  emptySearchText = '未找到匹配节点',
  className,
}: TreeProps<T>) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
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

  // Selection state (single)
  const isControlledSelect = selectedId !== undefined;
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(defaultSelectedId);
  const activeSelectedId = isControlledSelect ? selectedId : internalSelectedId;

  // Checked state (multiple)
  const isControlledCheck = checkedIds !== undefined;
  const [internalCheckedIds, setInternalCheckedIds] = useState<string[]>(() =>
    defaultCheckedIds ? [...defaultCheckedIds] : [],
  );
  const activeCheckedIds = isControlledCheck ? checkedIds : internalCheckedIds;
  const checkedSet = useMemo(() => new Set(activeCheckedIds), [activeCheckedIds]);

  // Search state
  const isControlledSearch = searchQuery !== undefined;
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const activeQuery = isControlledSearch ? searchQuery : internalSearchQuery;
  const trimmedQuery = activeQuery.trim();

  // Track user collapse overrides while a search filter is active
  const [searchCollapsedIds, setSearchCollapsedIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSearchCollapsedIds(new Set());
  }, [trimmedQuery]);

  // Lazy-loading state
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());
  const loadingIdsRef = useRef<Set<string>>(new Set());

  const labelGetter = getLabel ?? defaultGetLabel;
  const searchGetter = getSearchText ?? labelGetter;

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

  const visibleItems = useMemo(
    () => flattenVisibleTree(tree.roots, effectiveExpandedSet, searchResult?.visibleIds ?? null),
    [tree.roots, effectiveExpandedSet, searchResult],
  );

  const checkVisualMap = useMemo(() => {
    if (selectionMode !== 'multiple') return null;
    return computeCheckVisualMap(tree.roots, checkedSet, checkStrictly);
  }, [selectionMode, tree.roots, checkedSet, checkStrictly]);

  const safeItemHeight = Math.max(24, itemHeight);
  const safeOverscan = Math.max(0, Math.trunc(overscan));

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: visibleItems.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => safeItemHeight,
    overscan: safeOverscan,
    getItemKey: (index) => visibleItems[index]?.id ?? String(index),
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, safeItemHeight]);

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

      // Collapse path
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

      // Lazy load children before expanding if not yet loaded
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

  const emitCheckedIds = useCallback(
    (nextIds: string[]) => {
      if (!isControlledCheck) {
        setInternalCheckedIds(nextIds);
      }
      if (onCheckedIdsChange !== undefined) {
        const checkedNodes: T[] = [];
        for (const id of nextIds) {
          const found = tree.nodeMap.get(id);
          if (found !== undefined) {
            checkedNodes.push(found.data);
          }
        }
        onCheckedIdsChange(nextIds, checkedNodes);
      }
    },
    [isControlledCheck, onCheckedIdsChange, tree.nodeMap],
  );

  const handleToggleCheck = useCallback(
    (item: FlattenedTreeNode<T>) => {
      if (item.data.disabled) return;
      const visualState = checkVisualMap?.get(item.id) ?? 'unchecked';
      const shouldCheck = visualState !== 'checked';
      const nextIds = toggleTreeNodeCheck(item.id, shouldCheck, tree, checkedSet, checkStrictly);
      emitCheckedIds(nextIds);
    },
    [checkVisualMap, tree, checkedSet, checkStrictly, emitCheckedIds],
  );

  const handleNodeClick = useCallback(
    (item: FlattenedTreeNode<T>) => {
      if (item.data.disabled) return;
      if (selectionMode === 'single') {
        if (!isControlledSelect) {
          setInternalSelectedId(item.id);
        }
        onSelect?.(item.id, item.data);
        return;
      }
      if (selectionMode === 'multiple') {
        handleToggleCheck(item);
        onSelect?.(item.id, item.data);
        return;
      }
      onSelect?.(item.id, item.data);
    },
    [selectionMode, isControlledSelect, onSelect, handleToggleCheck],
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

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalHeight = rowVirtualizer.getTotalSize();
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={cx(
        'flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {/* Top Search Bar */}
      {searchable && (
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-2.5 py-2">
          <div className="relative flex min-w-0 flex-1 items-center">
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
              {searchResult.matchedIds.size} 项
            </span>
          )}
        </div>
      )}

      {/* Virtualized Tree Viewport */}
      <div
        ref={scrollContainerRef}
        role="tree"
        aria-multiselectable={selectionMode === 'multiple' ? true : undefined}
        style={{ height: resolvedHeight }}
        className="relative w-full overflow-auto"
      >
        {visibleItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-slate-400">
            <Inbox className="h-7 w-7 stroke-[1.5] text-slate-300" />
            <span className="text-xs">
              {trimmedQuery !== '' ? emptySearchText : emptyText}
            </span>
          </div>
        ) : (
          <div className="relative w-full" style={{ height: totalHeight }}>
            {virtualItems.map((virtualRow) => {
              const item = visibleItems[virtualRow.index];
              if (item === undefined) return null;

              const isSelected = selectionMode === 'single' && activeSelectedId === item.id;
              const isMatched = searchResult?.matchedIds.has(item.id) ?? false;
              const isLoading = loadingIds.has(item.id);
              const isDisabled = Boolean(item.data.disabled);
              const labelText = labelGetter(item.data);
              const checkState = checkVisualMap?.get(item.id) ?? 'unchecked';

              const meta = {
                depth: item.depth,
                hasChildren: item.hasChildren,
                isExpanded: item.isExpanded,
                isSelected,
                isMatched,
                query: trimmedQuery,
              };

              return (
                <div
                  key={item.id}
                  role="treeitem"
                  aria-level={item.depth + 1}
                  aria-expanded={item.hasChildren ? item.isExpanded : undefined}
                  aria-selected={selectionMode === 'single' ? isSelected : undefined}
                  aria-disabled={isDisabled || undefined}
                  onClick={() => handleNodeClick(item)}
                  style={{
                    position: 'absolute',
                    top: virtualRow.start,
                    left: 0,
                    width: '100%',
                    height: virtualRow.size,
                    paddingLeft: 8 + item.depth * indent,
                    paddingRight: 10,
                  }}
                  className={cx(
                    'flex items-center gap-1.5 text-sm select-none transition-colors',
                    isDisabled
                      ? 'cursor-not-allowed text-slate-400 opacity-60'
                      : 'cursor-pointer text-slate-700',
                    isSelected
                      ? 'bg-blue-50 font-medium text-blue-700'
                      : !isDisabled && 'hover:bg-slate-100/80',
                  )}
                >
                  {/* Expand / Collapse Trigger */}
                  {item.hasChildren ? (
                    <button
                      type="button"
                      aria-label={item.isExpanded ? '收起子节点' : '展开子节点'}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleExpand(item);
                      }}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      {isLoading ? (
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
                    <span className="inline-block h-5 w-5 shrink-0" aria-hidden="true" />
                  )}

                  {/* Multi-select Checkbox */}
                  {selectionMode === 'multiple' && (
                    <TreeCheckbox
                      state={checkState}
                      disabled={isDisabled}
                      ariaLabel={`勾选 ${labelText}`}
                      onChange={() => handleToggleCheck(item)}
                    />
                  )}

                  {/* Node Icon */}
                  {renderIcon !== undefined ? (
                    <span className="flex shrink-0 items-center">
                      {renderIcon(item.data, {
                        depth: item.depth,
                        hasChildren: item.hasChildren,
                        isExpanded: item.isExpanded,
                      })}
                    </span>
                  ) : showIcon ? (
                    item.hasChildren ? (
                      item.isExpanded ? (
                        <FolderOpen
                          className={cx(
                            'h-4 w-4 shrink-0',
                            isSelected ? 'text-blue-600' : 'text-amber-500/80',
                          )}
                        />
                      ) : (
                        <Folder
                          className={cx(
                            'h-4 w-4 shrink-0',
                            isSelected ? 'text-blue-600' : 'text-amber-500/80',
                          )}
                        />
                      )
                    ) : (
                      <FileText
                        className={cx(
                          'h-3.5 w-3.5 shrink-0',
                          isSelected ? 'text-blue-600' : 'text-slate-400',
                        )}
                      />
                    )
                  ) : null}

                  {/* Node Label with Search Highlight */}
                  <div className="min-w-0 flex-1 truncate">
                    {renderLabel !== undefined ? (
                      renderLabel(item.data, meta)
                    ) : trimmedQuery !== '' && isMatched ? (
                      <HighlightText text={labelText} query={trimmedQuery} />
                    ) : (
                      labelText
                    )}
                  </div>

                  {/* Optional Right Extra Slot */}
                  {renderExtra !== undefined && (
                    <div className="ml-1 shrink-0">{renderExtra(item.data, meta)}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
