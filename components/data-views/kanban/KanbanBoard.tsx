import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  AlertCircle,
  Calendar,
  GripVertical,
  Inbox,
  Loader2,
  User,
  X,
} from 'lucide-react';
import type {
  KanbanBoardProps,
  KanbanCard,
  KanbanCardPriority,
  KanbanCardRenderContext,
  KanbanCardTag,
  KanbanColumn,
  KanbanColumnSummary,
} from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function normalizeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    const msg = (error as { message: string }).message.trim();
    if (msg) return msg;
  }
  return '操作未通过校验';
}

function safeAdd(values: ReadonlyArray<number>): number {
  let cents = 0;
  for (const val of values) {
    if (Number.isFinite(val)) {
      cents += Math.round(val * 100);
    }
  }
  return cents / 100;
}

function formatSummaryNumber(value: number): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function extractNumericValue<T extends KanbanCard>(
  card: T,
  sumField: keyof T | ((card: T) => number | null | undefined),
): number {
  const raw =
    typeof sumField === 'function'
      ? sumField(card)
      : (card[sumField] as unknown);
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

const PRIORITY_ACCENT: Record<KanbanCardPriority, { bar: string; label: string; badge: string }> = {
  low: {
    bar: 'bg-slate-300',
    label: '低',
    badge: 'bg-slate-100 text-slate-600',
  },
  medium: {
    bar: 'bg-blue-500',
    label: '中',
    badge: 'bg-blue-50 text-blue-700',
  },
  high: {
    bar: 'bg-amber-500',
    label: '高',
    badge: 'bg-amber-50 text-amber-700',
  },
  urgent: {
    bar: 'bg-rose-500',
    label: '紧急',
    badge: 'bg-rose-50 text-rose-700',
  },
};

const TAG_COLOR_CLASS: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/15',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/15',
};

function renderTag(tag: KanbanCardTag | string, index: number): ReactNode {
  const normalized: KanbanCardTag = typeof tag === 'string' ? { label: tag } : tag;
  const presetClass = normalized.color ? TAG_COLOR_CLASS[normalized.color] : undefined;
  const customStyle: CSSProperties | undefined =
    normalized.color && !presetClass
      ? {
          color: normalized.color,
          backgroundColor: `${normalized.color}14`,
          borderColor: `${normalized.color}33`,
        }
      : undefined;

  return (
    <span
      key={`${normalized.label}-${index}`}
      style={customStyle}
      className={cx(
        'inline-flex max-w-full items-center truncate rounded px-1.5 py-0.5 text-[11px] font-medium leading-4',
        presetClass
          ? cx('ring-1 ring-inset', presetClass)
          : customStyle
            ? 'border'
            : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/15',
      )}
    >
      {normalized.label}
    </span>
  );
}

function DefaultKanbanCard<T extends KanbanCard>({
  card,
  context,
}: {
  card: T;
  context: KanbanCardRenderContext;
}) {
  const priority = card.priority ? PRIORITY_ACCENT[card.priority] : undefined;
  const formattedAmount =
    card.amountText ??
    (typeof card.amount === 'number' && Number.isFinite(card.amount)
      ? formatSummaryNumber(card.amount)
      : undefined);

  return (
    <div
      className={cx(
        'relative overflow-hidden rounded-lg border bg-white p-3 transition-shadow',
        context.isOverlay
          ? 'border-blue-300 shadow-lg ring-2 ring-blue-500/20'
          : 'border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:shadow-sm',
        context.isPending && 'border-blue-200 bg-blue-50/25',
      )}
    >
      {priority && (
        <span
          aria-hidden="true"
          className={cx('absolute inset-y-0 left-0 w-1', priority.bar)}
        />
      )}

      <div className={cx(priority && 'pl-1.5')}>
        {/* Top metadata row: code + priority / pending */}
        {(card.code || priority || context.isPending) && (
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {card.code && (
                <span className="truncate font-mono text-[11px] font-medium text-slate-500">
                  {card.code}
                </span>
              )}
              {priority && (
                <span
                  className={cx(
                    'inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-medium leading-none',
                    priority.badge,
                  )}
                >
                  {priority.label}
                </span>
              )}
            </div>
            {context.isPending ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                同步中
              </span>
            ) : (
              !card.disabled && (
                <GripVertical
                  className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-slate-400"
                  aria-hidden="true"
                />
              )
            )}
          </div>
        )}

        {/* Title */}
        <div className="line-clamp-2 text-sm font-medium leading-snug text-slate-800">
          {card.title}
        </div>

        {/* Amount */}
        {formattedAmount && (
          <div className="mt-2 text-sm font-semibold tabular-nums text-slate-900">
            {formattedAmount}
          </div>
        )}

        {/* Tags */}
        {card.tags && card.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {card.tags.map((tag, idx) => renderTag(tag, idx))}
          </div>
        )}

        {/* Footer: assignee & due date */}
        {(card.assignee || card.dueDate) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
            <div className="flex min-w-0 items-center gap-1">
              {card.assignee && (
                <>
                  <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{card.assignee}</span>
                </>
              )}
            </div>
            {card.dueDate && (
              <div
                className={cx(
                  'flex shrink-0 items-center gap-1 tabular-nums',
                  card.overdue ? 'font-medium text-rose-600' : 'text-slate-500',
                )}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{card.dueDate}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface DraggableCardWrapperProps<T extends KanbanCard> {
  card: T;
  column: KanbanColumn;
  isPending: boolean;
  boardDisabled: boolean;
  renderCard?: (card: T, context: KanbanCardRenderContext) => ReactNode;
  onCardClick?: (card: T, column: KanbanColumn) => void;
}

function DraggableCardWrapper<T extends KanbanCard>({
  card,
  column,
  isPending,
  boardDisabled,
  renderCard,
  onCardClick,
}: DraggableCardWrapperProps<T>) {
  const dragDisabled = boardDisabled || Boolean(card.disabled) || isPending;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: card.id,
    disabled: dragDisabled,
    data: { card, columnId: column.id },
  });

  const context: KanbanCardRenderContext = {
    column,
    isDragging,
    isOverlay: false,
    isPending,
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (isDragging) return;
        onCardClick?.(card, column);
      }}
      className={cx(
        'group select-none outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-lg',
        dragDisabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
        onCardClick && dragDisabled && 'cursor-pointer',
        isDragging && 'opacity-35',
      )}
    >
      {renderCard ? (
        renderCard(card, context)
      ) : (
        <DefaultKanbanCard card={card} context={context} />
      )}
    </div>
  );
}

interface DroppableColumnProps<T extends KanbanCard> {
  column: KanbanColumn;
  cards: ReadonlyArray<T>;
  summary: KanbanColumnSummary<T>;
  showSummary: boolean;
  summaryFormatter?: (summary: KanbanColumnSummary<T>) => ReactNode;
  columnWidth: number;
  boardDisabled: boolean;
  pendingCardIds: ReadonlySet<string>;
  emptyColumnText: string;
  renderEmptyColumn?: (column: KanbanColumn, isOver: boolean) => ReactNode;
  renderCard?: (card: T, context: KanbanCardRenderContext) => ReactNode;
  onCardClick?: (card: T, column: KanbanColumn) => void;
}

function DroppableColumn<T extends KanbanCard>({
  column,
  cards,
  summary,
  showSummary,
  summaryFormatter,
  columnWidth,
  boardDisabled,
  pendingCardIds,
  emptyColumnText,
  renderEmptyColumn,
  renderCard,
  onCardClick,
}: DroppableColumnProps<T>) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    disabled: boardDisabled || Boolean(column.disabled),
    data: { column },
  });

  const isOverWip =
    typeof column.wipLimit === 'number' &&
    column.wipLimit > 0 &&
    summary.count > column.wipLimit;

  const summaryNode = summaryFormatter
    ? summaryFormatter(summary)
    : showSummary
      ? formatSummaryNumber(summary.total)
      : null;

  return (
    <section
      aria-label={column.title}
      style={{ width: columnWidth, minWidth: columnWidth }}
      className={cx(
        'flex max-h-full shrink-0 flex-col rounded-lg border transition-colors',
        isOver && !column.disabled
          ? 'border-blue-400 bg-blue-50/50 ring-2 ring-blue-500/15'
          : 'border-slate-200/80 bg-slate-50/80',
        column.disabled && 'opacity-75',
      )}
    >
      {/* Column Header */}
      <div className="shrink-0 border-b border-slate-200/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: column.color ?? '#94a3b8' }}
            />
            <h3 className="truncate text-sm font-semibold text-slate-800">{column.title}</h3>
          </div>
          <span
            className={cx(
              'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium tabular-nums',
              isOverWip
                ? 'bg-rose-100 text-rose-700'
                : 'bg-slate-200/70 text-slate-600',
            )}
            title={isOverWip ? `已超出在制品上限 (${column.wipLimit})` : undefined}
          >
            {column.wipLimit ? `${summary.count}/${column.wipLimit}` : summary.count}
          </span>
        </div>

        {(column.description || summaryNode !== null) && (
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
            {column.description ? (
              <span className="truncate text-slate-500">{column.description}</span>
            ) : (
              <span className="text-slate-400">汇总</span>
            )}
            {summaryNode !== null && (
              <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                {summaryNode}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Droppable Cards Container */}
      <div
        ref={setNodeRef}
        className="flex min-h-[140px] flex-1 flex-col gap-2.5 overflow-y-auto p-2.5"
      >
        {cards.length > 0 ? (
          cards.map((card) => (
            <DraggableCardWrapper
              key={card.id}
              card={card}
              column={column}
              isPending={pendingCardIds.has(card.id)}
              boardDisabled={boardDisabled}
              renderCard={renderCard}
              onCardClick={onCardClick}
            />
          ))
        ) : (
          <div
            className={cx(
              'flex flex-1 flex-col items-center justify-center rounded-md border border-dashed px-3 py-8 text-center transition-colors',
              isOver && !column.disabled
                ? 'border-blue-400 bg-blue-50/70 text-blue-600'
                : 'border-slate-200 bg-white/50 text-slate-400',
            )}
          >
            {renderEmptyColumn ? (
              renderEmptyColumn(column, isOver)
            ) : (
              <>
                <Inbox className="mb-1.5 h-6 w-6 stroke-[1.5]" aria-hidden="true" />
                <span className="text-xs">{emptyColumnText}</span>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const kanbanCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) return pointerHits;
  const rectHits = rectIntersection(args);
  if (rectHits.length > 0) return rectHits;
  return closestCorners(args);
};

interface OptimisticMove {
  fromCol: string;
  toCol: string;
  moveId: number;
}

export function KanbanBoard<T extends KanbanCard = KanbanCard>({
  columns,
  cards,
  onMoveCard,
  onMoveError,
  onCardClick,
  renderCard,
  sumField,
  summaryFormatter,
  emptyColumnText = '暂无卡片，可拖拽至此',
  renderEmptyColumn,
  columnWidth = 300,
  height,
  disabled = false,
  loading = false,
  className,
}: KanbanBoardProps<T>) {
  // Committed cards mirror external `cards` prop while also supporting local commits
  const [localCards, setLocalCards] = useState<ReadonlyArray<T>>(() => cards);
  // In-flight optimistic column overrides keyed by card.id
  const [optimisticMoves, setOptimisticMoves] = useState<Record<string, OptimisticMove>>({});
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const moveSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setLocalCards(cards);
  }, [cards]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const columnMap = useMemo(() => {
    const map = new Map<string, KanbanColumn>();
    for (const col of columns) {
      map.set(col.id, col);
    }
    return map;
  }, [columns]);

  // Apply active optimistic overrides on top of committed cards
  const effectiveCards = useMemo<ReadonlyArray<T>>(() => {
    const keys = Object.keys(optimisticMoves);
    if (keys.length === 0) return localCards;
    return localCards.map((card) => {
      const override = optimisticMoves[card.id];
      if (!override || override.toCol === card.columnId) return card;
      return { ...card, columnId: override.toCol };
    });
  }, [localCards, optimisticMoves]);

  const cardMap = useMemo(() => {
    const map = new Map<string, T>();
    for (const card of effectiveCards) {
      map.set(card.id, card);
    }
    return map;
  }, [effectiveCards]);

  const pendingCardIds = useMemo(
    () => new Set(Object.keys(optimisticMoves)),
    [optimisticMoves],
  );

  // Group cards by column and compute column summaries
  const groupedColumns = useMemo(() => {
    const buckets = new Map<string, T[]>();
    for (const col of columns) {
      buckets.set(col.id, []);
    }
    for (const card of effectiveCards) {
      const bucket = buckets.get(card.columnId);
      if (bucket) {
        bucket.push(card);
      }
    }

    return columns.map((column) => {
      const colCards = buckets.get(column.id) ?? [];
      const total = sumField
        ? safeAdd(colCards.map((card) => extractNumericValue(card, sumField)))
        : 0;
      const summary: KanbanColumnSummary<T> = {
        column,
        cards: colCards,
        count: colCards.length,
        total,
      };
      return { column, cards: colCards, summary };
    });
  }, [columns, effectiveCards, sumField]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveCardId(String(event.active.id));
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveCardId(null);
  }, []);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveCardId(null);
      if (disabled) return;

      const { active, over } = event;
      if (!over) return;

      const cardId = String(active.id);
      const toCol = String(over.id);
      const targetColumn = columnMap.get(toCol);
      if (!targetColumn || targetColumn.disabled) return;

      const card = cardMap.get(cardId);
      if (!card || card.disabled) return;

      const fromCol = card.columnId;
      if (fromCol === toCol) return;

      // Clear previous banner on new move attempt
      setMoveError(null);

      // Apply optimistic move immediately
      moveSeqRef.current += 1;
      const moveId = moveSeqRef.current;

      setOptimisticMoves((prev) => ({
        ...prev,
        [cardId]: { fromCol, toCol, moveId },
      }));

      if (!onMoveCard) {
        // Pure local mode when no callback is provided
        setLocalCards((prev) =>
          prev.map((item) => (item.id === cardId ? { ...item, columnId: toCol } : item)),
        );
        setOptimisticMoves((prev) => {
          if (prev[cardId]?.moveId !== moveId) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        });
        return;
      }

      try {
        await onMoveCard(cardId, fromCol, toCol, card);
        if (!isMountedRef.current) return;

        // Commit into localCards so UI remains consistent even if parent does not immediately re-pass cards
        setLocalCards((prev) =>
          prev.map((item) => (item.id === cardId ? { ...item, columnId: toCol } : item)),
        );
        setOptimisticMoves((prev) => {
          if (prev[cardId]?.moveId !== moveId) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        });
      } catch (error) {
        if (!isMountedRef.current) return;

        // Rollback optimistic override and ensure card returns to fromCol
        setOptimisticMoves((prev) => {
          if (prev[cardId]?.moveId !== moveId) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        });
        setLocalCards((prev) =>
          prev.map((item) => (item.id === cardId ? { ...item, columnId: fromCol } : item)),
        );

        const fromTitle = columnMap.get(fromCol)?.title ?? fromCol;
        const reason = normalizeErrorMessage(error);
        setMoveError(`移动「${card.title}」失败：${reason}，已自动回滚至「${fromTitle}」`);
        onMoveError?.(error, { cardId, fromCol, toCol, card });
      }
    },
    [disabled, columnMap, cardMap, onMoveCard, onMoveError],
  );

  const activeCard = activeCardId ? cardMap.get(activeCardId) : undefined;
  const activeColumn = activeCard ? columnMap.get(activeCard.columnId) : undefined;
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={cx(
        'relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {/* Rollback Error Banner */}
      {moveError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            <span className="truncate font-medium">{moveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMoveError(null)}
            aria-label="关闭错误提示"
            className="shrink-0 rounded p-0.5 text-rose-500 transition-colors hover:bg-rose-100 hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Columns Horizontal Scroll Area */}
      <DndContext
        sensors={sensors}
        collisionDetection={kanbanCollisionDetection}
        onDragStart={handleDragStart}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
      >
        <div
          style={resolvedHeight ? { height: resolvedHeight } : undefined}
          className="flex min-h-[320px] w-full gap-3 overflow-x-auto p-3"
        >
          {groupedColumns.map(({ column, cards: colCards, summary }) => (
            <DroppableColumn
              key={column.id}
              column={column}
              cards={colCards}
              summary={summary}
              showSummary={sumField !== undefined}
              summaryFormatter={summaryFormatter}
              columnWidth={columnWidth}
              boardDisabled={disabled}
              pendingCardIds={pendingCardIds}
              emptyColumnText={emptyColumnText}
              renderEmptyColumn={renderEmptyColumn}
              renderCard={renderCard}
              onCardClick={onCardClick}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {activeCard && activeColumn ? (
            <div style={{ width: columnWidth - 20 }} className="cursor-grabbing">
              {renderCard ? (
                renderCard(activeCard, {
                  column: activeColumn,
                  isDragging: true,
                  isOverlay: true,
                  isPending: pendingCardIds.has(activeCard.id),
                })
              ) : (
                <DefaultKanbanCard
                  card={activeCard}
                  context={{
                    column: activeColumn,
                    isDragging: true,
                    isOverlay: true,
                    isPending: pendingCardIds.has(activeCard.id),
                  }}
                />
              )}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>看板加载中...</span>
          </div>
        </div>
      )}
    </div>
  );
}
