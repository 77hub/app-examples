import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  X,
} from 'lucide-react';
import {
  addDays,
  addMonths,
  addWeeks,
  formatFullDate,
  formatPeriodTitle,
  getMonthGridDates,
  getViewRange,
  getWeekDates,
  getWeekdayLabels,
  getWeekdayShort,
  groupEventsByDateKey,
  isSameMonth,
  isToday,
  isWeekend,
  parseCalendarDate,
  startOfDay,
  toDateKey,
  type NormalizedCalendarEvent,
} from './date-utils';
import type {
  CalendarEvent,
  CalendarEventColor,
  CalendarViewMode,
  CalendarViewProps,
} from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

interface ColorVisual {
  chipClass?: string;
  dotClass?: string;
  borderClass?: string;
  badgeClass?: string;
  customColor?: string;
}

const PRESET_COLOR_MAP: Record<string, Omit<ColorVisual, 'customColor'>> = {
  blue: {
    chipClass: 'bg-blue-50 text-blue-700 hover:bg-blue-100/90 border-blue-200/80',
    dotClass: 'bg-blue-500',
    borderClass: 'border-l-blue-500',
    badgeClass: 'bg-blue-100/80 text-blue-700',
  },
  emerald: {
    chipClass: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100/90 border-emerald-200/80',
    dotClass: 'bg-emerald-500',
    borderClass: 'border-l-emerald-500',
    badgeClass: 'bg-emerald-100/80 text-emerald-700',
  },
  amber: {
    chipClass: 'bg-amber-50 text-amber-800 hover:bg-amber-100/90 border-amber-200/80',
    dotClass: 'bg-amber-500',
    borderClass: 'border-l-amber-500',
    badgeClass: 'bg-amber-100/80 text-amber-800',
  },
  rose: {
    chipClass: 'bg-rose-50 text-rose-700 hover:bg-rose-100/90 border-rose-200/80',
    dotClass: 'bg-rose-500',
    borderClass: 'border-l-rose-500',
    badgeClass: 'bg-rose-100/80 text-rose-700',
  },
  violet: {
    chipClass: 'bg-violet-50 text-violet-700 hover:bg-violet-100/90 border-violet-200/80',
    dotClass: 'bg-violet-500',
    borderClass: 'border-l-violet-500',
    badgeClass: 'bg-violet-100/80 text-violet-700',
  },
  slate: {
    chipClass: 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 border-slate-200',
    dotClass: 'bg-slate-400',
    borderClass: 'border-l-slate-400',
    badgeClass: 'bg-slate-200/80 text-slate-700',
  },
};

function resolveEventColor(color?: CalendarEventColor): ColorVisual {
  const key = color ?? 'blue';
  const preset = PRESET_COLOR_MAP[key];
  if (preset) return preset;
  return { customColor: key };
}

const VIEW_TABS: ReadonlyArray<{ value: CalendarViewMode; label: string }> = [
  { value: 'month', label: '月' },
  { value: 'week', label: '周' },
  { value: 'day', label: '日' },
];

interface OverflowDialogProps<T extends CalendarEvent> {
  date: Date | null;
  events: ReadonlyArray<NormalizedCalendarEvent<T>>;
  onClose: () => void;
  onEventClick?: (event: T) => void;
  renderEvent?: CalendarViewProps<T>['renderEvent'];
}

function DayOverflowDialog<T extends CalendarEvent>({
  date,
  events,
  onClose,
  onEventClick,
  renderEvent,
}: OverflowDialogProps<T>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (date) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [date]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      onCloseRef.current();
    };
    dialog.addEventListener('close', handleNativeClose);

    // Safari fallback for browsers without native <dialog closedby="any">
    const needsClosedByFallback =
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!isDialogContent) {
        dialog.close();
      }
    };

    if (needsClosedByFallback) {
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (needsClosedByFallback) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, []);

  const dateKey = date ? toDateKey(date) : '';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-[1px]"
    >
      {date && (
        <div className="flex max-h-[75vh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <h3 id={titleId} className="truncate text-sm font-semibold text-slate-800">
                {formatFullDate(date)}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">共 {events.length} 项日程</p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="关闭弹窗"
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
            {events.map((item) => {
              const visual = resolveEventColor(item.raw.color);
              const customBorder: CSSProperties | undefined = visual.customColor
                ? { borderLeftColor: visual.customColor }
                : undefined;

              return (
                <button
                  key={`${item.raw.id}-${dateKey}`}
                  type="button"
                  onClick={() => {
                    onEventClick?.(item.raw);
                    dialogRef.current?.close();
                  }}
                  style={customBorder}
                  className={cx(
                    'flex w-full flex-col gap-1 rounded-md border border-slate-200 border-l-[3px] bg-white px-3 py-2 text-left transition-colors hover:bg-slate-50',
                    visual.borderClass,
                  )}
                >
                  {renderEvent ? (
                    renderEvent(item.raw, { view: 'day', compact: false, dateKey })
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-800">
                          {item.raw.title}
                        </span>
                        {item.raw.statusLabel && (
                          <span
                            className={cx(
                              'shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium leading-4',
                              visual.badgeClass ?? 'bg-slate-100 text-slate-600',
                            )}
                          >
                            {item.raw.statusLabel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{item.timeText}</span>
                      </div>
                      {item.raw.description && (
                        <p className="line-clamp-2 text-xs text-slate-500">
                          {item.raw.description}
                        </p>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </dialog>
  );
}

export function CalendarView<T extends CalendarEvent = CalendarEvent>({
  events,
  view: controlledView,
  defaultView = 'month',
  onViewChange,
  date: controlledDate,
  defaultDate,
  onDateChange,
  onRangeChange,
  onEventClick,
  onDateClick,
  renderEvent,
  maxVisiblePerDay = 3,
  weekStartsOn = 1,
  toolbarExtra,
  loading = false,
  emptyDayText = '当天暂无日程安排',
  className,
}: CalendarViewProps<T>) {
  const [internalView, setInternalView] = useState<CalendarViewMode>(defaultView);
  const [internalDate, setInternalDate] = useState<Date>(() =>
    defaultDate !== undefined ? startOfDay(parseCalendarDate(defaultDate)) : startOfDay(new Date()),
  );
  const [overflowDate, setOverflowDate] = useState<Date | null>(null);

  const activeView = controlledView ?? internalView;
  const activeDate = useMemo(
    () =>
      controlledDate !== undefined
        ? startOfDay(parseCalendarDate(controlledDate))
        : internalDate,
    [controlledDate, internalDate],
  );

  const safeMaxVisible = Math.max(1, Math.trunc(maxVisiblePerDay));

  const setView = useCallback(
    (next: CalendarViewMode) => {
      if (controlledView === undefined) {
        setInternalView(next);
      }
      onViewChange?.(next);
    },
    [controlledView, onViewChange],
  );

  const setDate = useCallback(
    (next: Date) => {
      const normalized = startOfDay(next);
      if (controlledDate === undefined) {
        setInternalDate(normalized);
      }
      onDateChange?.(normalized);
    },
    [controlledDate, onDateChange],
  );

  const range = useMemo(
    () => getViewRange(activeDate, activeView, weekStartsOn),
    [activeDate, activeView, weekStartsOn],
  );

  // Deduplicate onRangeChange and keep callback ref stable to avoid fetch loops
  const onRangeChangeRef = useRef(onRangeChange);
  onRangeChangeRef.current = onRangeChange;
  const lastRangeSigRef = useRef<string>('');

  useEffect(() => {
    const signature = `${range.view}|${range.startKey}|${range.endKey}`;
    if (lastRangeSigRef.current === signature) return;
    lastRangeSigRef.current = signature;
    onRangeChangeRef.current?.(range);
  }, [range]);

  const handlePrev = useCallback(() => {
    if (activeView === 'month') {
      setDate(addMonths(activeDate, -1));
    } else if (activeView === 'week') {
      setDate(addWeeks(activeDate, -1));
    } else {
      setDate(addDays(activeDate, -1));
    }
  }, [activeView, activeDate, setDate]);

  const handleNext = useCallback(() => {
    if (activeView === 'month') {
      setDate(addMonths(activeDate, 1));
    } else if (activeView === 'week') {
      setDate(addWeeks(activeDate, 1));
    } else {
      setDate(addDays(activeDate, 1));
    }
  }, [activeView, activeDate, setDate]);

  const handleToday = useCallback(() => {
    setDate(new Date());
  }, [setDate]);

  const eventsByDay = useMemo(
    () => groupEventsByDateKey(events, range.start, range.end),
    [events, range.start, range.end],
  );

  const weekdayLabels = useMemo(() => getWeekdayLabels(weekStartsOn), [weekStartsOn]);
  const monthDates = useMemo(
    () => (activeView === 'month' ? getMonthGridDates(activeDate, weekStartsOn) : []),
    [activeView, activeDate, weekStartsOn],
  );
  const weekDates = useMemo(
    () => (activeView === 'week' ? getWeekDates(activeDate, weekStartsOn) : []),
    [activeView, activeDate, weekStartsOn],
  );
  const periodTitle = useMemo(
    () => formatPeriodTitle(activeDate, activeView, weekStartsOn),
    [activeDate, activeView, weekStartsOn],
  );

  const overflowEvents = useMemo(() => {
    if (!overflowDate) return [];
    return eventsByDay.get(toDateKey(overflowDate)) ?? [];
  }, [overflowDate, eventsByDay]);

  const renderCompactEventChip = (
    item: NormalizedCalendarEvent<T>,
    dateKey: string,
  ): ReactNode => {
    const visual = resolveEventColor(item.raw.color);
    const customStyle: CSSProperties | undefined = visual.customColor
      ? {
          color: visual.customColor,
          backgroundColor: `${visual.customColor}14`,
          borderColor: `${visual.customColor}40`,
        }
      : undefined;

    return (
      <button
        key={`${item.raw.id}-${dateKey}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEventClick?.(item.raw);
        }}
        style={customStyle}
        title={`${item.timeText} ${item.raw.title}`}
        className={cx(
          'flex w-full items-center gap-1.5 rounded border px-1.5 py-0.5 text-left text-xs leading-4 transition-colors',
          visual.chipClass ?? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
        )}
      >
        {renderEvent ? (
          renderEvent(item.raw, { view: 'month', compact: true, dateKey })
        ) : (
          <>
            <span
              aria-hidden="true"
              style={visual.customColor ? { backgroundColor: visual.customColor } : undefined}
              className={cx('h-1.5 w-1.5 shrink-0 rounded-full', visual.dotClass)}
            />
            {!item.isAllDay && (
              <span className="shrink-0 text-[10px] opacity-80 tabular-nums">
                {item.timeText.split(' ')[0]}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate font-medium">{item.raw.title}</span>
            {item.raw.statusLabel && (
              <span className="hidden shrink-0 rounded bg-white/70 px-1 text-[10px] leading-3.5 sm:inline">
                {item.raw.statusLabel}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  const renderDetailedEventCard = (
    item: NormalizedCalendarEvent<T>,
    viewMode: 'week' | 'day',
    dateKey: string,
  ): ReactNode => {
    const visual = resolveEventColor(item.raw.color);
    const customBorder: CSSProperties | undefined = visual.customColor
      ? { borderLeftColor: visual.customColor }
      : undefined;

    return (
      <button
        key={`${item.raw.id}-${dateKey}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEventClick?.(item.raw);
        }}
        style={customBorder}
        className={cx(
          'flex w-full flex-col gap-1 rounded-md border border-slate-200 border-l-[3px] bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-slate-300 hover:bg-slate-50/70',
          viewMode === 'week' ? 'p-2' : 'px-3.5 py-2.5',
          visual.borderClass,
        )}
      >
        {renderEvent ? (
          renderEvent(item.raw, { view: viewMode, compact: false, dateKey })
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <span
                className={cx(
                  'font-medium text-slate-800',
                  viewMode === 'week' ? 'line-clamp-2 text-xs leading-snug' : 'text-sm',
                )}
              >
                {item.raw.title}
              </span>
              {item.raw.statusLabel && (
                <span
                  className={cx(
                    'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-4',
                    visual.badgeClass ?? 'bg-slate-100 text-slate-600',
                  )}
                >
                  {item.raw.statusLabel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.timeText}</span>
            </div>
            {item.raw.description && (
              <p
                className={cx(
                  'text-xs text-slate-500',
                  viewMode === 'week' ? 'line-clamp-2' : 'line-clamp-3',
                )}
              >
                {item.raw.description}
              </p>
            )}
          </>
        )}
      </button>
    );
  };

  const activeDayKey = toDateKey(activeDate);
  const activeDayEvents = eventsByDay.get(activeDayKey) ?? [];

  return (
    <div
      className={cx(
        'relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white',
        className,
      )}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="上一周期"
              className="rounded-l-md px-2 py-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="border-x border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              今天
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="下一周期"
              className="rounded-r-md px-2 py-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="ml-1 text-sm font-semibold text-slate-800 sm:text-base">
            {periodTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          {toolbarExtra}
          <div
            role="tablist"
            aria-label="日历视图切换"
            className="inline-flex rounded-md border border-slate-200 bg-slate-100/80 p-0.5"
          >
            {VIEW_TABS.map((tab) => {
              const selected = activeView === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setView(tab.value)}
                  className={cx(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    selected
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Month View: 6 x 7 grid */}
      {activeView === 'month' && (
        <div className="flex flex-col">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {weekdayLabels.map((label) => (
              <div
                key={label}
                className="border-r border-slate-200/70 px-2.5 py-2 text-center text-xs font-medium text-slate-500 last:border-r-0"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {monthDates.map((cellDate, idx) => {
              const key = toDateKey(cellDate);
              const inCurrentMonth = isSameMonth(cellDate, activeDate);
              const today = isToday(cellDate);
              const weekend = isWeekend(cellDate);
              const dayEvents = eventsByDay.get(key) ?? [];
              const visibleEvents = dayEvents.slice(0, safeMaxVisible);
              const hiddenCount = dayEvents.length - visibleEvents.length;
              const isLastRow = idx >= 35;

              return (
                <div
                  key={key}
                  onClick={onDateClick ? () => onDateClick(cellDate, key) : undefined}
                  className={cx(
                    'flex min-h-[112px] flex-col border-r border-slate-200/70 p-1.5 transition-colors [&:nth-child(7n)]:border-r-0',
                    !isLastRow && 'border-b border-slate-200/70',
                    !inCurrentMonth
                      ? 'bg-slate-50/70 text-slate-400'
                      : weekend
                        ? 'bg-slate-50/30'
                        : 'bg-white',
                    onDateClick && 'cursor-pointer hover:bg-blue-50/25',
                  )}
                >
                  <div className="mb-1 flex items-center justify-between px-0.5">
                    <span
                      className={cx(
                        'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-medium tabular-nums',
                        today
                          ? 'bg-blue-600 font-semibold text-white'
                          : inCurrentMonth
                            ? 'text-slate-700'
                            : 'text-slate-400',
                      )}
                    >
                      {cellDate.getDate()}
                    </span>
                    {!inCurrentMonth && cellDate.getDate() === 1 && (
                      <span className="text-[10px] text-slate-400">
                        {cellDate.getMonth() + 1}月
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-1">
                    {visibleEvents.map((item) => renderCompactEventChip(item, key))}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOverflowDate(cellDate);
                        }}
                        className="mt-0.5 w-fit rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
                      >
                        +{hiddenCount} 更多
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View: 7 columns */}
      {activeView === 'week' && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7">
            {weekDates.map((colDate) => {
              const key = toDateKey(colDate);
              const today = isToday(colDate);
              const weekend = isWeekend(colDate);
              const dayEvents = eventsByDay.get(key) ?? [];

              return (
                <div
                  key={key}
                  onClick={onDateClick ? () => onDateClick(colDate, key) : undefined}
                  className={cx(
                    'flex min-h-[380px] flex-col border-r border-slate-200/70 last:border-r-0',
                    weekend ? 'bg-slate-50/40' : 'bg-white',
                    onDateClick && 'cursor-pointer',
                  )}
                >
                  <div
                    className={cx(
                      'flex flex-col items-center gap-1 border-b border-slate-200 px-2 py-2.5',
                      today ? 'bg-blue-50/60' : 'bg-slate-50/80',
                    )}
                  >
                    <span className="text-[11px] font-medium text-slate-500">
                      {getWeekdayShort(colDate)}
                    </span>
                    <span
                      className={cx(
                        'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                        today ? 'bg-blue-600 text-white' : 'text-slate-800',
                      )}
                    >
                      {colDate.getDate()}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col gap-2 p-2">
                    {dayEvents.length > 0 ? (
                      dayEvents.map((item) => renderDetailedEventCard(item, 'week', key))
                    ) : (
                      <div className="flex flex-1 items-center justify-center text-[11px] text-slate-300">
                        无日程
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day View: single-day agenda */}
      {activeView === 'day' && (
        <div
          onClick={onDateClick ? () => onDateClick(activeDate, activeDayKey) : undefined}
          className={cx('min-h-[360px] p-4', onDateClick && 'cursor-pointer')}
        >
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className={cx(
                  'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
                  isToday(activeDate)
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600',
                )}
              >
                {isToday(activeDate) ? '今天' : getWeekdayShort(activeDate)}
              </span>
              <span className="text-sm font-semibold text-slate-800">
                {formatFullDate(activeDate)}
              </span>
            </div>
            <span className="text-xs text-slate-500">共 {activeDayEvents.length} 项</span>
          </div>

          {activeDayEvents.length > 0 ? (
            <div className="space-y-2.5">
              {activeDayEvents.map((item) => renderDetailedEventCard(item, 'day', activeDayKey))}
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-slate-400">
              <CalendarDays className="h-9 w-9 stroke-[1.5] text-slate-300" aria-hidden="true" />
              <span className="text-sm">{emptyDayText}</span>
            </div>
          )}
        </div>
      )}

      {/* Overflow +N More Native Modal Dialog */}
      <DayOverflowDialog
        date={overflowDate}
        events={overflowEvents}
        onClose={() => setOverflowDate(null)}
        onEventClick={onEventClick}
        renderEvent={renderEvent}
      />

      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>日程加载中...</span>
          </div>
        </div>
      )}
    </div>
  );
}
