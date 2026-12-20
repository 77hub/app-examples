import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  Diamond,
  FolderKanban,
  Inbox,
  Loader2,
  X,
} from 'lucide-react';
import {
  addDays,
  barRangeToRect,
  buildRoundedOrthogonalPath,
  buildTimelineScale,
  buildVisibleGanttRows,
  dateToX,
  deltaPxToDeltaDays,
  diffDays,
  formatShortDate,
  parseGanttDate,
  resolveTimelineRange,
  toDateKey,
  type Point2D,
} from './time-scale';
import type {
  GanttChartProps,
  GanttTask,
  GanttTaskDates,
  GanttZoomLevel,
} from './types';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

function normalizeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    const msg = (error as { message: string }).message.trim();
    if (msg) return msg;
  }
  return '日期调整未通过校验';
}

interface TaskVisualPalette {
  track: string;
  progressFrom: string;
  progressTo: string;
  ring: string;
  ringHover: string;
  shadow: string;
  dot: string;
  badgeBg: string;
  badgeText: string;
  haloBg: string;
  haloRing: string;
}

const PALETTE_PRESETS: Record<
  'blue' | 'indigo' | 'emerald' | 'rose' | 'amber' | 'slate',
  TaskVisualPalette
> = {
  blue: {
    track: '#EFF6FF',
    progressFrom: '#60A5FA',
    progressTo: '#3B82F6',
    ring: 'rgba(59, 130, 246, 0.28)',
    ringHover: 'rgba(59, 130, 246, 0.52)',
    shadow: '0 1px 2px rgba(59, 130, 246, 0.14)',
    dot: '#3B82F6',
    badgeBg: '#EFF6FF',
    badgeText: '#1D4ED8',
    haloBg: 'rgba(59, 130, 246, 0.14)',
    haloRing: 'rgba(59, 130, 246, 0.28)',
  },
  indigo: {
    track: '#EEF2FF',
    progressFrom: '#818CF8',
    progressTo: '#6366F1',
    ring: 'rgba(99, 102, 241, 0.28)',
    ringHover: 'rgba(99, 102, 241, 0.52)',
    shadow: '0 1px 2px rgba(99, 102, 241, 0.14)',
    dot: '#6366F1',
    badgeBg: '#EEF2FF',
    badgeText: '#4338CA',
    haloBg: 'rgba(99, 102, 241, 0.14)',
    haloRing: 'rgba(99, 102, 241, 0.28)',
  },
  emerald: {
    track: '#ECFDF5',
    progressFrom: '#34D399',
    progressTo: '#10B981',
    ring: 'rgba(16, 185, 129, 0.30)',
    ringHover: 'rgba(16, 185, 129, 0.54)',
    shadow: '0 1px 2px rgba(16, 185, 129, 0.14)',
    dot: '#10B981',
    badgeBg: '#ECFDF5',
    badgeText: '#047857',
    haloBg: 'rgba(16, 185, 129, 0.14)',
    haloRing: 'rgba(16, 185, 129, 0.28)',
  },
  rose: {
    track: '#FFF1F2',
    progressFrom: '#FB7185',
    progressTo: '#F43F5E',
    ring: 'rgba(244, 63, 94, 0.30)',
    ringHover: 'rgba(244, 63, 94, 0.55)',
    shadow: '0 1px 2px rgba(244, 63, 94, 0.16)',
    dot: '#F43F5E',
    badgeBg: '#FFF1F2',
    badgeText: '#BE123C',
    haloBg: 'rgba(244, 63, 94, 0.14)',
    haloRing: 'rgba(244, 63, 94, 0.28)',
  },
  amber: {
    track: '#FFFBEB',
    progressFrom: '#FBBF24',
    progressTo: '#F59E0B',
    ring: 'rgba(245, 158, 11, 0.34)',
    ringHover: 'rgba(245, 158, 11, 0.58)',
    shadow: '0 1px 3px rgba(245, 158, 11, 0.20)',
    dot: '#F59E0B',
    badgeBg: '#FFFBEB',
    badgeText: '#B45309',
    haloBg: 'rgba(245, 158, 11, 0.15)',
    haloRing: 'rgba(245, 158, 11, 0.30)',
  },
  slate: {
    track: '#F1F5F9',
    progressFrom: '#94A3B8',
    progressTo: '#64748B',
    ring: 'rgba(148, 163, 184, 0.42)',
    ringHover: 'rgba(100, 116, 139, 0.62)',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
    dot: '#64748B',
    badgeBg: '#F1F5F9',
    badgeText: '#475569',
    haloBg: 'rgba(100, 116, 139, 0.14)',
    haloRing: 'rgba(100, 116, 139, 0.26)',
  },
};

const HEX_TO_PRESET: Record<string, keyof typeof PALETTE_PRESETS> = {
  '#3b82f6': 'blue',
  '#2563eb': 'blue',
  '#0284c7': 'blue',
  '#0ea5e9': 'blue',
  '#6366f1': 'indigo',
  '#4f46e5': 'indigo',
  '#7c3aed': 'indigo',
  '#8b5cf6': 'indigo',
  '#10b981': 'emerald',
  '#059669': 'emerald',
  '#22c55e': 'emerald',
  '#16a34a': 'emerald',
  '#f43f5e': 'rose',
  '#e11d48': 'rose',
  '#ef4444': 'rose',
  '#dc2626': 'rose',
  '#f59e0b': 'amber',
  '#d97706': 'amber',
  '#eab308': 'amber',
  '#64748b': 'slate',
  '#475569': 'slate',
  '#94a3b8': 'slate',
};

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const normalized = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(normalized)) {
    return {
      r: parseInt(normalized[0] + normalized[0], 16),
      g: parseInt(normalized[1] + normalized[1], 16),
      b: parseInt(normalized[2] + normalized[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return {
      r: parseInt(normalized.slice(0, 2), 16),
      g: parseInt(normalized.slice(2, 4), 16),
      b: parseInt(normalized.slice(4, 6), 16),
    };
  }
  return null;
}

function resolveTaskPalette(
  task: GanttTask,
  options: { isMilestone: boolean; isDelayed: boolean; progress: number },
): TaskVisualPalette {
  if (options.isDelayed) {
    return PALETTE_PRESETS.rose;
  }

  const rawColor = task.color?.trim().toLowerCase();
  if (rawColor) {
    const presetKey = HEX_TO_PRESET[rawColor];
    if (presetKey) {
      return PALETTE_PRESETS[presetKey];
    }
    const rgb = parseHexRgb(rawColor);
    if (rgb) {
      const { r, g, b } = rgb;
      return {
        track: `rgba(${r}, ${g}, ${b}, 0.12)`,
        progressFrom: `rgba(${r}, ${g}, ${b}, 0.78)`,
        progressTo: `rgba(${r}, ${g}, ${b}, 0.94)`,
        ring: `rgba(${r}, ${g}, ${b}, 0.30)`,
        ringHover: `rgba(${r}, ${g}, ${b}, 0.54)`,
        shadow: `0 1px 2px rgba(${r}, ${g}, ${b}, 0.16)`,
        dot: rawColor,
        badgeBg: `rgba(${r}, ${g}, ${b}, 0.10)`,
        badgeText: rawColor,
        haloBg: `rgba(${r}, ${g}, ${b}, 0.14)`,
        haloRing: `rgba(${r}, ${g}, ${b}, 0.28)`,
      };
    }
  }

  if (options.isMilestone) {
    return PALETTE_PRESETS.amber;
  }

  const statusText = (task.statusLabel ?? '').toLowerCase();
  if (/延期|超期|风险|滞后|阻塞|异常|delay|overdue|risk|blocked/.test(statusText)) {
    return PALETTE_PRESETS.rose;
  }
  if (options.progress >= 100 || /完成|生效|通过|done|complete|finished/.test(statusText)) {
    return PALETTE_PRESETS.emerald;
  }
  if (/审批|评审|复核|review|approv/.test(statusText)) {
    return PALETTE_PRESETS.indigo;
  }
  if (options.progress <= 0 || /未开始|草稿|待|todo|draft|pending|not started/.test(statusText)) {
    return PALETTE_PRESETS.slate;
  }

  return PALETTE_PRESETS.blue;
}

function getAssigneeInitial(assignee?: string): string | null {
  const trimmed = assignee?.trim();
  if (!trimmed) return null;
  const first = Array.from(trimmed)[0];
  return first ? first.toUpperCase() : null;
}

const ZOOM_OPTIONS: ReadonlyArray<{ value: GanttZoomLevel; label: string }> = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'quarter', label: '季' },
];

const HEADER_HEIGHT = 60;
const TOOLTIP_WIDTH = 276;
const TOOLTIP_MARGIN = 12;

type DragMode = 'move' | 'resize-start' | 'resize-end';

interface ActiveDragState {
  taskId: string;
  mode: DragMode;
  originClientX: number;
  origStart: Date;
  origEnd: Date;
  previewStart: Date;
  previewEnd: Date;
  activated: boolean;
}

interface OptimisticDateOverride {
  prevDates: GanttTaskDates;
  nextDates: GanttTaskDates;
  seq: number;
}

interface TooltipAnchor {
  taskId: string;
  rect: { left: number; right: number; top: number; bottom: number; width: number };
  pointerX: number;
}

interface ComputedTooltipPosition {
  left: number;
  top: number;
  visible: boolean;
}

const WEEKEND_HATCH_STYLE = {
  backgroundColor: 'rgba(248, 250, 252, 0.82)',
  backgroundImage:
    'repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(148, 163, 184, 0.07) 5px, rgba(148, 163, 184, 0.07) 6px)',
} as const;

const TODAY_DASH_LINE_STYLE = {
  width: 1.5,
  backgroundImage:
    'repeating-linear-gradient(to bottom, rgba(244, 63, 94, 0.55) 0 4px, transparent 4px 8px)',
} as const;

const BASELINE_STRIP_STYLE = {
  backgroundColor: 'rgba(148, 163, 184, 0.16)',
  backgroundImage:
    'repeating-linear-gradient(90deg, rgba(100, 116, 139, 0.68) 0 4px, transparent 4px 7px)',
} as const;

export function GanttChart<T extends GanttTask = GanttTask>({
  tasks,
  zoom: controlledZoom,
  defaultZoom = 'week',
  onZoomChange,
  rangeStart,
  rangeEnd,
  editable = false,
  onTaskDatesChange,
  onTaskDatesError,
  onTaskClick,
  renderTaskLabel,
  showDependencies = true,
  showTodayLine = true,
  defaultExpandedIds,
  sidebarWidth = 290,
  rowHeight = 44,
  height = 500,
  toolbarExtra,
  loading = false,
  emptyText = '暂无排期任务',
  className,
}: GanttChartProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const markerId = useId().replace(/:/g, '');
  const [internalZoom, setInternalZoom] = useState<GanttZoomLevel>(defaultZoom);
  const [localTasks, setLocalTasks] = useState<ReadonlyArray<T>>(() => tasks);
  const [optimisticDates, setOptimisticDates] = useState<Record<string, OptimisticDateOverride>>(
    {},
  );
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [tooltipAnchor, setTooltipAnchor] = useState<TooltipAnchor | null>(null);
  const [tooltipPos, setTooltipPos] = useState<ComputedTooltipPosition>({
    left: 0,
    top: 0,
    visible: false,
  });
  const [dateError, setDateError] = useState<string | null>(null);
  const [scrollShadowLeft, setScrollShadowLeft] = useState(false);

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => {
    if (!defaultExpandedIds) return new Set();
    const expandedSet = new Set(defaultExpandedIds);
    const parentIds = new Set<string>();
    for (const task of tasks) {
      if (task.parentId) parentIds.add(task.parentId);
    }
    const collapsed = new Set<string>();
    for (const pid of parentIds) {
      if (!expandedSet.has(pid)) collapsed.add(pid);
    }
    return collapsed;
  });

  const seqRef = useRef(0);
  const isMountedRef = useRef(true);
  const dragStateRef = useRef<ActiveDragState | null>(null);
  dragStateRef.current = dragState;
  const suppressClickTaskRef = useRef<string | null>(null);
  const initialCenteredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  const activeZoom = controlledZoom ?? internalZoom;
  const safeRowHeight = Math.max(38, rowHeight);

  const handleZoomChange = useCallback(
    (next: GanttZoomLevel) => {
      if (controlledZoom === undefined) {
        setInternalZoom(next);
      }
      onZoomChange?.(next);
    },
    [controlledZoom, onZoomChange],
  );

  // Merge localTasks + optimistic overrides + active drag preview
  const effectiveTasks = useMemo<ReadonlyArray<T>>(() => {
    const hasOptimistic = Object.keys(optimisticDates).length > 0;
    if (!hasOptimistic && !dragState?.activated) return localTasks;

    return localTasks.map((task) => {
      if (dragState?.activated && dragState.taskId === task.id) {
        return {
          ...task,
          startDate: toDateKey(dragState.previewStart),
          endDate: toDateKey(dragState.previewEnd),
        };
      }
      const override = optimisticDates[task.id];
      if (override) {
        return {
          ...task,
          startDate: override.nextDates.startDate,
          endDate: override.nextDates.endDate,
        };
      }
      return task;
    });
  }, [localTasks, optimisticDates, dragState]);

  const parentIdSet = useMemo(() => {
    const byId = new Set(effectiveTasks.map((t) => t.id));
    const parents = new Set<string>();
    for (const task of effectiveTasks) {
      if (task.parentId && task.parentId !== task.id && byId.has(task.parentId)) {
        parents.add(task.parentId);
      }
    }
    return parents;
  }, [effectiveTasks]);

  const visibleRows = useMemo(
    () => buildVisibleGanttRows(effectiveTasks, collapsedIds),
    [effectiveTasks, collapsedIds],
  );

  const timelineRange = useMemo(
    () => resolveTimelineRange(effectiveTasks, activeZoom, rangeStart, rangeEnd),
    [effectiveTasks, activeZoom, rangeStart, rangeEnd],
  );

  const scale = useMemo(
    () => buildTimelineScale(timelineRange.start, timelineRange.end, activeZoom),
    [timelineRange.start, timelineRange.end, activeZoom],
  );

  const todayDate = useMemo(() => parseGanttDate(new Date()), []);
  const todayX = useMemo(() => {
    const x = dateToX(todayDate, scale.rangeStart, scale.dayWidth);
    if (x < 0 || x > scale.totalWidth) return null;
    return x + scale.dayWidth / 2;
  }, [todayDate, scale]);

  const handleScrollToToday = useCallback(() => {
    const container = scrollRef.current;
    if (!container || todayX === null) return;
    const viewportTimelineWidth = Math.max(200, container.clientWidth - sidebarWidth);
    const targetScrollLeft = Math.max(0, todayX - viewportTimelineWidth / 2);
    container.scrollTo({ left: targetScrollLeft, behavior: 'smooth' });
  }, [todayX, sidebarWidth]);

  const toggleExpand = useCallback((taskId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  }, []);

  const allCollapsed = parentIdSet.size > 0 && collapsedIds.size >= parentIdSet.size;
  const handleToggleAll = useCallback(() => {
    if (allCollapsed) {
      setCollapsedIds(new Set());
    } else {
      setCollapsedIds(new Set(parentIdSet));
    }
  }, [allCollapsed, parentIdSet]);

  // Precompute bar geometry & semantic palette per visible row
  const rowLayouts = useMemo(() => {
    const layouts = visibleRows.map((row, index) => {
      const planStart = parseGanttDate(row.task.startDate);
      const rawPlanEnd = parseGanttDate(row.task.endDate);
      const planEnd = rawPlanEnd.getTime() < planStart.getTime() ? planStart : rawPlanEnd;
      const planRect = barRangeToRect(planStart, planEnd, scale.rangeStart, scale.dayWidth);

      let actualRect: {
        left: number;
        width: number;
        durationDays: number;
        start: Date;
        end: Date;
        isDelayed: boolean;
        varianceDays: number;
      } | null = null;

      if (row.task.actualStartDate) {
        const aStart = parseGanttDate(row.task.actualStartDate);
        const rawAEnd = row.task.actualEndDate
          ? parseGanttDate(row.task.actualEndDate)
          : aStart;
        const aEnd = rawAEnd.getTime() < aStart.getTime() ? aStart : rawAEnd;
        const rect = barRangeToRect(aStart, aEnd, scale.rangeStart, scale.dayWidth);
        const varianceDays = diffDays(planEnd, aEnd);
        actualRect = {
          left: rect.left,
          width: rect.width,
          durationDays: rect.durationDays,
          start: aStart,
          end: aEnd,
          isDelayed: varianceDays > 0,
          varianceDays,
        };
      }

      const isMilestone = row.task.type === 'milestone';
      const isSummary = !isMilestone && (row.task.type === 'summary' || row.hasChildren);
      const hasDualBar = actualRect !== null && !isMilestone && !isSummary;
      const progress = Math.max(0, Math.min(100, row.task.progress ?? 0));
      const palette = resolveTaskPalette(row.task, {
        isMilestone,
        isDelayed: Boolean(actualRect?.isDelayed),
        progress,
      });

      const primaryRect = hasDualBar && actualRect ? actualRect : planRect;
      const milestoneX = planRect.left + scale.dayWidth / 2;
      const anchorStartX = isMilestone ? milestoneX - 10 : primaryRect.left;
      const anchorEndX = isMilestone ? milestoneX + 10 : primaryRect.left + primaryRect.width;
      const centerY = index * safeRowHeight + safeRowHeight / 2;

      return {
        row,
        index,
        planStart,
        planEnd,
        planRect,
        actualRect,
        primaryRect,
        hasDualBar,
        isMilestone,
        isSummary,
        progress,
        palette,
        milestoneX,
        anchorStartX,
        anchorEndX,
        centerY,
      };
    });

    const map = new Map<string, (typeof layouts)[number]>();
    for (const item of layouts) {
      map.set(item.row.task.id, item);
    }
    return { list: layouts, map };
  }, [visibleRows, scale.rangeStart, scale.dayWidth, safeRowHeight]);

  // Gently frame the initial task cluster when horizontal canvas overflows viewport
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || rowLayouts.list.length === 0) return;

    const firstStartX = Math.min(...rowLayouts.list.map((item) => item.planRect.left));
    const datasetKey = `${activeZoom}:${rowLayouts.list.length}:${Math.round(firstStartX)}`;
    if (initialCenteredKeyRef.current === datasetKey) return;
    initialCenteredKeyRef.current = datasetKey;

    const viewportTimelineWidth = Math.max(200, el.clientWidth - sidebarWidth);
    if (scale.totalWidth > viewportTimelineWidth && firstStartX > 120) {
      const targetLeft = Math.max(
        0,
        Math.min(firstStartX - 64, scale.totalWidth - viewportTimelineWidth),
      );
      el.scrollLeft = targetLeft;
      setScrollShadowLeft(targetLeft > 1);
    }
  }, [activeZoom, rowLayouts.list, scale.totalWidth, sidebarWidth]);

  // Build rounded orthogonal Finish-to-Start SVG dependency edges
  const dependencyPaths = useMemo(() => {
    if (!showDependencies) return [];
    const paths: Array<{
      key: string;
      fromId: string;
      toId: string;
      d: string;
    }> = [];

    // Keep stub compact (8px) so vertical bends stay inside the 12px gap before external right badges
    const exitStub = 8;
    const enterStub = 12;

    for (const target of rowLayouts.list) {
      const deps = target.row.task.dependencies;
      if (!deps || deps.length === 0) continue;

      for (const predId of deps) {
        const source = rowLayouts.map.get(predId);
        if (!source || source.row.task.id === target.row.task.id) continue;

        const x2 = target.anchorStartX - 2;
        const y2 = target.centerY;
        const y1 = source.centerY;

        let waypoints: Point2D[];

        // Milestone outgoing edge going vertically nearby: exit cleanly from bottom/top tip to avoid crossing its right label
        if (source.isMilestone && y2 !== y1 && x2 < source.milestoneX + 160) {
          const dir = y2 > y1 ? 1 : -1;
          const startX = source.milestoneX;
          const startY = y1 + dir * 10;

          if (x2 >= startX + 14) {
            waypoints = [
              { x: startX, y: startY },
              { x: startX, y: y2 },
              { x: x2, y: y2 },
            ];
          } else {
            const midY =
              Math.abs(y2 - y1) >= safeRowHeight
                ? y1 + dir * (safeRowHeight / 2)
                : (startY + y2) / 2;
            waypoints = [
              { x: startX, y: startY },
              { x: startX, y: midY },
              { x: x2 - enterStub, y: midY },
              { x: x2 - enterStub, y: y2 },
              { x: x2, y: y2 },
            ];
          }
        } else {
          const x1 = source.anchorEndX + 1;

          if (Math.abs(y2 - y1) < 1) {
            waypoints = [
              { x: x1, y: y1 },
              { x: x2, y: y2 },
            ];
          } else if (x2 >= x1 + exitStub + enterStub) {
            const midX = x1 + Math.min(exitStub, (x2 - x1) / 2);
            waypoints = [
              { x: x1, y: y1 },
              { x: midX, y: y1 },
              { x: midX, y: y2 },
              { x: x2, y: y2 },
            ];
          } else {
            const dir = y2 >= y1 ? 1 : -1;
            const midY =
              Math.abs(y2 - y1) >= safeRowHeight
                ? y1 + dir * (safeRowHeight / 2)
                : y1 + dir * (safeRowHeight * 0.44);
            waypoints = [
              { x: x1, y: y1 },
              { x: x1 + exitStub, y: y1 },
              { x: x1 + exitStub, y: midY },
              { x: x2 - enterStub, y: midY },
              { x: x2 - enterStub, y: y2 },
              { x: x2, y: y2 },
            ];
          }
        }

        const d = buildRoundedOrthogonalPath(waypoints, 6);
        paths.push({
          key: `${predId}->${target.row.task.id}`,
          fromId: predId,
          toId: target.row.task.id,
          d,
        });
      }
    }
    return paths;
  }, [showDependencies, rowLayouts, safeRowHeight]);

  // Sort edges so highlighted dependencies always paint above dimmed edges
  const sortedDependencyPaths = useMemo(() => {
    if (!hoveredTaskId || dependencyPaths.length <= 1) return dependencyPaths;
    const normal: typeof dependencyPaths = [];
    const active: typeof dependencyPaths = [];
    for (const edge of dependencyPaths) {
      if (edge.fromId === hoveredTaskId || edge.toId === hoveredTaskId) {
        active.push(edge);
      } else {
        normal.push(edge);
      }
    }
    return [...normal, ...active];
  }, [dependencyPaths, hoveredTaskId]);

  const hasActiveDependencyHighlight = useMemo(() => {
    if (!hoveredTaskId) return false;
    return dependencyPaths.some(
      (edge) => edge.fromId === hoveredTaskId || edge.toId === hoveredTaskId,
    );
  }, [dependencyPaths, hoveredTaskId]);

  // Compute viewport-safe position for the floating hover detail card
  const hoveredLayout = useMemo(() => {
    if (!tooltipAnchor || dragState?.activated) return null;
    return rowLayouts.map.get(tooltipAnchor.taskId) ?? null;
  }, [tooltipAnchor, dragState?.activated, rowLayouts.map]);

  useLayoutEffect(() => {
    if (!tooltipAnchor || !hoveredLayout || dragState?.activated) {
      setTooltipPos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardEl = tooltipRef.current;
    const cardW = cardEl ? cardEl.offsetWidth || TOOLTIP_WIDTH : TOOLTIP_WIDTH;
    const cardH = cardEl ? cardEl.offsetHeight || 136 : 136;

    const { rect, pointerX } = tooltipAnchor;
    const anchorCenterX =
      rect.width > vw * 0.6 ? pointerX : rect.left + rect.width / 2;
    const left = Math.max(
      TOOLTIP_MARGIN,
      Math.min(anchorCenterX - cardW / 2, vw - cardW - TOOLTIP_MARGIN),
    );

    const spaceAbove = rect.top - TOOLTIP_MARGIN;
    const placeAbove = spaceAbove >= cardH + 10 || rect.bottom + cardH + 10 > vh;
    let top = placeAbove ? rect.top - cardH - 10 : rect.bottom + 10;
    top = Math.max(TOOLTIP_MARGIN, Math.min(top, vh - cardH - TOOLTIP_MARGIN));

    setTooltipPos({ left, top, visible: true });
  }, [tooltipAnchor, hoveredLayout, dragState?.activated]);

  const showBarTooltip = useCallback(
    (taskId: string, e: ReactMouseEvent<HTMLElement>) => {
      if (dragStateRef.current?.activated) return;
      const r = e.currentTarget.getBoundingClientRect();
      setTooltipAnchor({
        taskId,
        rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width },
        pointerX: e.clientX,
      });
    },
    [],
  );

  const hideBarTooltip = useCallback((taskId: string) => {
    setTooltipAnchor((prev) => (prev?.taskId === taskId ? null : prev));
  }, []);

  // Commit dragged dates with optimistic update & automatic rollback on error
  const commitDraggedDates = useCallback(
    async (task: T, prevDates: GanttTaskDates, nextDates: GanttTaskDates) => {
      setDateError(null);
      seqRef.current += 1;
      const seq = seqRef.current;

      setOptimisticDates((prev) => ({
        ...prev,
        [task.id]: { prevDates, nextDates, seq },
      }));

      if (!onTaskDatesChange) {
        setLocalTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? { ...item, startDate: nextDates.startDate, endDate: nextDates.endDate }
              : item,
          ),
        );
        setOptimisticDates((prev) => {
          if (prev[task.id]?.seq !== seq) return prev;
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
        return;
      }

      try {
        await onTaskDatesChange(task.id, nextDates, task);
        if (!isMountedRef.current) return;

        setLocalTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? { ...item, startDate: nextDates.startDate, endDate: nextDates.endDate }
              : item,
          ),
        );
        setOptimisticDates((prev) => {
          if (prev[task.id]?.seq !== seq) return prev;
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
      } catch (error) {
        if (!isMountedRef.current) return;

        setOptimisticDates((prev) => {
          if (prev[task.id]?.seq !== seq) return prev;
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
        setLocalTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? { ...item, startDate: prevDates.startDate, endDate: prevDates.endDate }
              : item,
          ),
        );

        const reason = normalizeErrorMessage(error);
        setDateError(
          `调整「${task.name}」排期失败：${reason}，已自动回滚至 ${prevDates.startDate} ~ ${prevDates.endDate}`,
        );
        onTaskDatesError?.(error, { taskId: task.id, prevDates, nextDates, task });
      }
    },
    [onTaskDatesChange, onTaskDatesError],
  );

  // Pointer Events handlers for native bar drag & resize
  const handleBarPointerDown = useCallback(
    (
      e: ReactPointerEvent<HTMLElement>,
      task: T,
      planStart: Date,
      planEnd: Date,
      mode: DragMode,
    ) => {
      if (!editable || task.disabled || optimisticDates[task.id]) return;
      if (e.button !== 0) return;

      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setTooltipAnchor(null);

      setDragState({
        taskId: task.id,
        mode,
        originClientX: e.clientX,
        origStart: planStart,
        origEnd: planEnd,
        previewStart: planStart,
        previewEnd: planEnd,
        activated: false,
      });
    },
    [editable, optimisticDates],
  );

  const handleBarPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>, isMilestone: boolean) => {
      const current = dragStateRef.current;
      if (!current) return;

      const deltaPx = e.clientX - current.originClientX;
      if (!current.activated && Math.abs(deltaPx) < 4) return;

      const deltaDays = deltaPxToDeltaDays(deltaPx, scale.dayWidth);
      let nextStart = current.origStart;
      let nextEnd = current.origEnd;

      if (current.mode === 'move' || isMilestone) {
        nextStart = addDays(current.origStart, deltaDays);
        nextEnd = isMilestone ? nextStart : addDays(current.origEnd, deltaDays);
      } else if (current.mode === 'resize-start') {
        const candidate = addDays(current.origStart, deltaDays);
        nextStart =
          candidate.getTime() > current.origEnd.getTime() ? current.origEnd : candidate;
      } else if (current.mode === 'resize-end') {
        const candidate = addDays(current.origEnd, deltaDays);
        nextEnd =
          candidate.getTime() < current.origStart.getTime() ? current.origStart : candidate;
      }

      if (
        current.activated &&
        nextStart.getTime() === current.previewStart.getTime() &&
        nextEnd.getTime() === current.previewEnd.getTime()
      ) {
        return;
      }

      setDragState({
        ...current,
        activated: true,
        previewStart: nextStart,
        previewEnd: nextEnd,
      });
    },
    [scale.dayWidth],
  );

  const handleBarPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>, task: T) => {
      const current = dragStateRef.current;
      if (!current || current.taskId !== task.id) return;

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      setDragState(null);

      if (!current.activated) return;

      suppressClickTaskRef.current = task.id;
      window.setTimeout(() => {
        if (suppressClickTaskRef.current === task.id) {
          suppressClickTaskRef.current = null;
        }
      }, 0);

      const prevDates: GanttTaskDates = {
        startDate: toDateKey(current.origStart),
        endDate: toDateKey(current.origEnd),
      };
      const nextDates: GanttTaskDates = {
        startDate: toDateKey(current.previewStart),
        endDate: toDateKey(current.previewEnd),
      };

      if (
        prevDates.startDate === nextDates.startDate &&
        prevDates.endDate === nextDates.endDate
      ) {
        return;
      }

      void commitDraggedDates(task, prevDates, nextDates);
    },
    [commitDraggedDates],
  );

  const handleBarPointerCancel = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const next = el.scrollLeft > 1;
    setScrollShadowLeft((prev) => (prev === next ? prev : next));
    setTooltipAnchor(null);
  }, []);

  const bodyHeight = Math.max(visibleRows.length * safeRowHeight, 220);
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;
  const totalCanvasWidth = sidebarWidth + scale.totalWidth;
  const showHatchedWeekends = activeZoom === 'day' || activeZoom === 'week';

  return (
    <div
      className={cx(
        'relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
        className,
      )}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
          {/* Zoom Switcher */}
          <div
            role="tablist"
            aria-label="甘特图时间缩放"
            className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/75 p-0.5"
          >
            {ZOOM_OPTIONS.map((opt) => {
              const selected = activeZoom === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleZoomChange(opt.value)}
                  className={cx(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150',
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/70'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {showTodayLine && todayX !== null && (
            <button
              type="button"
              onClick={handleScrollToToday}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              <Crosshair className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              定位今日
            </button>
          )}

          {parentIdSet.size > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  全部展开
                </>
              ) : (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  全部折叠
                </>
              )}
            </button>
          )}
        </div>

        {/* Refined Legend & Extra */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <div className="hidden items-center gap-3.5 md:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="relative inline-block h-[7px] w-4" aria-hidden="true">
                <span className="block h-[4px] w-4 rounded-t-[1.5px] bg-slate-700" />
                <span className="absolute bottom-0 left-0 h-0 w-0 border-r-[3px] border-t-[3px] border-r-transparent border-t-slate-700" />
                <span className="absolute bottom-0 right-0 h-0 w-0 border-l-[3px] border-t-[3px] border-l-transparent border-t-slate-700" />
              </span>
              阶段汇总
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="relative inline-block h-2.5 w-4 overflow-hidden rounded-[3px] bg-blue-50 ring-1 ring-blue-500/30"
                aria-hidden="true"
              >
                <span className="block h-full w-2.5 bg-blue-500" />
              </span>
              进行中
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-4 rounded-[3px] bg-emerald-500/90 ring-1 ring-emerald-500/30"
                aria-hidden="true"
              />
              已完成
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[3px] w-4 rounded-full"
                style={BASELINE_STRIP_STYLE}
                aria-hidden="true"
              />
              计划基准
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400/20"
                aria-hidden="true"
              >
                <span className="h-2 w-2 rotate-45 rounded-[1.5px] bg-amber-500" />
              </span>
              里程碑
            </span>
          </div>
          {toolbarExtra}
        </div>
      </div>

      {/* Rollback Error Banner */}
      {dateError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-rose-200/80 bg-rose-50/90 px-4 py-2 text-xs text-rose-700"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            <span className="truncate font-medium">{dateError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDateError(null)}
            aria-label="关闭错误提示"
            className="shrink-0 rounded-md p-0.5 text-rose-500 transition-colors hover:bg-rose-100 hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Scroll Viewport (Left Sticky WBS + Right Timeline) */}
      <div className="relative min-w-0" style={{ height: resolvedHeight }}>
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full w-full overflow-auto"
        >
          <div
            className="flex min-h-full flex-col"
            style={{ width: totalCanvasWidth, minWidth: '100%' }}
          >
            {/* Sticky Top Header */}
            <div
              style={{ height: HEADER_HEIGHT }}
              className="sticky top-0 z-30 flex shrink-0 border-b border-slate-200/80 bg-slate-50"
            >
              {/* Top-Left Corner Header */}
              <div
                style={{ width: sidebarWidth, minWidth: sidebarWidth }}
                className={cx(
                  'sticky left-0 z-40 flex h-full shrink-0 items-center justify-between border-r border-slate-200/80 bg-slate-50 px-3.5 text-xs font-semibold text-slate-600 transition-shadow',
                  scrollShadowLeft && 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.08)]',
                )}
              >
                <span className="tracking-tight text-slate-700">任务 / WBS</span>
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium tabular-nums text-slate-500">
                  {effectiveTasks.length} 项
                </span>
              </div>

              {/* Right 2-Tier Timeline Scale Header */}
              <div
                style={{ width: scale.totalWidth, minWidth: scale.totalWidth }}
                className="relative h-full shrink-0 select-none"
              >
                {/* Top Tier: Month / Year Grouping */}
                <div className="relative h-[28px] border-b border-slate-200/70 bg-slate-50">
                  {scale.topCells.map((cell) => (
                    <div
                      key={cell.key}
                      style={{ left: cell.left, width: cell.width }}
                      className="absolute inset-y-0 flex items-center border-r border-slate-200/70 px-3 text-[11px] font-semibold tracking-wide text-slate-600"
                    >
                      <span
                        style={{ left: sidebarWidth + 12 }}
                        className="sticky inline-block max-w-full truncate"
                      >
                        {cell.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Bottom Tier: Day / Week / Month / Quarter Ticks */}
                <div className="relative h-[32px] bg-white">
                  {scale.bottomCells.map((cell) => (
                    <div
                      key={cell.key}
                      style={{ left: cell.left, width: cell.width }}
                      className={cx(
                        'absolute inset-y-0 flex items-center justify-center gap-1 border-r border-slate-100 px-1 text-[11px] tabular-nums transition-colors',
                        cell.isToday && activeZoom === 'day'
                          ? 'bg-rose-50/70 font-semibold text-rose-600'
                          : cell.isToday
                            ? 'bg-rose-50/35 font-semibold text-slate-800'
                            : cell.isWeekend
                              ? 'bg-slate-50/85 text-slate-400'
                              : 'font-medium text-slate-500',
                      )}
                    >
                      {activeZoom === 'day' ? (
                        <div className="flex flex-col items-center leading-none">
                          <span className="text-[11px] font-medium">{cell.label}</span>
                          {cell.subLabel && (
                            <span
                              className={cx(
                                'mt-0.5 text-[9px] font-normal',
                                cell.isToday
                                  ? 'text-rose-400'
                                  : cell.isWeekend
                                    ? 'text-slate-300'
                                    : 'text-slate-400',
                              )}
                            >
                              {cell.subLabel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <>
                          <span className="truncate">{cell.label}</span>
                          {cell.subLabel && cell.width >= 96 && (
                            <span className="truncate text-[10px] font-normal text-slate-400">
                              {cell.subLabel}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>

                {/* Today Pill Badge in Header */}
                {showTodayLine && todayX !== null && (
                  <div
                    style={{ left: todayX }}
                    className="pointer-events-none absolute -bottom-[1px] z-20 -translate-x-1/2"
                  >
                    <span className="inline-flex items-center rounded-full bg-rose-500/95 px-2 py-[2px] text-[10px] font-medium leading-none tracking-wide text-white shadow-[0_2px_6px_rgba(244,63,94,0.35)]">
                      今天
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Body: Left WBS Tree + Right Timeline Grid & SVG Dependencies */}
            {visibleRows.length > 0 ? (
              <div className="relative flex flex-1" style={{ minHeight: bodyHeight }}>
                {/* Left Sticky WBS Column */}
                <div
                  style={{ width: sidebarWidth, minWidth: sidebarWidth }}
                  className={cx(
                    'sticky left-0 z-20 shrink-0 border-r border-slate-200/80 bg-white transition-shadow',
                    scrollShadowLeft && 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.08)]',
                  )}
                >
                  {rowLayouts.list.map(
                    ({ row, planStart, planEnd, isMilestone, isSummary, palette }) => {
                      const { task, depth, hasChildren, expanded } = row;
                      const isHovered = hoveredTaskId === task.id;
                      const isPending = Boolean(optimisticDates[task.id]);

                      return (
                        <div
                          key={task.id}
                          style={{ height: safeRowHeight }}
                          onMouseEnter={() => setHoveredTaskId(task.id)}
                          onMouseLeave={() =>
                            setHoveredTaskId((prev) => (prev === task.id ? null : prev))
                          }
                          onClick={() => onTaskClick?.(task)}
                          className={cx(
                            'relative flex items-center justify-between gap-2 border-b border-slate-100/90 px-3 text-xs transition-colors duration-150',
                            isHovered
                              ? 'bg-indigo-50/45'
                              : isSummary
                                ? 'bg-slate-50/45'
                                : 'bg-white',
                            onTaskClick && 'cursor-pointer',
                          )}
                        >
                          {/* Subtle Left Hover Accent */}
                          {isHovered && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-indigo-500/80"
                            />
                          )}

                          <div
                            className="flex min-w-0 flex-1 items-center gap-1.5"
                            style={{ paddingLeft: depth * 16 }}
                          >
                            {hasChildren ? (
                              <button
                                type="button"
                                aria-label={expanded ? '折叠子任务' : '展开子任务'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpand(task.id);
                                }}
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                              >
                                {expanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ) : (
                              <span className="h-5 w-4 shrink-0" aria-hidden="true" />
                            )}

                            {isMilestone ? (
                              <Diamond
                                className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                                aria-hidden="true"
                              />
                            ) : isSummary ? (
                              <FolderKanban
                                className="h-3.5 w-3.5 shrink-0 text-slate-600"
                                aria-hidden="true"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: palette.dot }}
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              {renderTaskLabel ? (
                                renderTaskLabel(task, depth)
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  {task.code && (
                                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                      {task.code}
                                    </span>
                                  )}
                                  <span
                                    title={task.name}
                                    className={cx(
                                      'truncate',
                                      isSummary
                                        ? 'font-semibold text-slate-800'
                                        : 'font-medium text-slate-700',
                                    )}
                                  >
                                    {task.name}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 tabular-nums text-[11px] font-medium text-slate-400">
                            {isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                            ) : (
                              <span>
                                {isMilestone
                                  ? formatShortDate(planStart)
                                  : `${diffDays(planStart, planEnd) + 1}d`}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>

                {/* Right Timeline Canvas */}
                <div
                  style={{
                    width: scale.totalWidth,
                    minWidth: scale.totalWidth,
                    height: visibleRows.length * safeRowHeight,
                  }}
                  className="relative shrink-0 bg-white"
                >
                  {/* Weekend / Non-Working Day Soft Column Shading */}
                  {scale.weekendBands.length > 0 && (
                    <div className="pointer-events-none absolute inset-0">
                      {scale.weekendBands.map((band) => (
                        <div
                          key={band.key}
                          style={{
                            left: band.left,
                            width: band.width,
                            ...(showHatchedWeekends
                              ? WEEKEND_HATCH_STYLE
                              : { backgroundColor: 'rgba(248, 250, 252, 0.58)' }),
                          }}
                          className="absolute inset-y-0"
                        />
                      ))}
                    </div>
                  )}

                  {/* Subtle Vertical Grid Lines */}
                  <div className="pointer-events-none absolute inset-0">
                    {scale.bottomCells.map((cell) => (
                      <div
                        key={cell.key}
                        style={{ left: cell.left, width: cell.width }}
                        className="absolute inset-y-0 border-r border-slate-100/90"
                      />
                    ))}
                  </div>

                  {/* Horizontal Row Dividers & Linked Hover Highlights */}
                  <div className="pointer-events-none absolute inset-0">
                    {rowLayouts.list.map(({ row, index, isSummary }) => {
                      const isHovered = hoveredTaskId === row.task.id;
                      return (
                        <div
                          key={row.task.id}
                          style={{ top: index * safeRowHeight, height: safeRowHeight }}
                          className={cx(
                            'absolute inset-x-0 border-b border-slate-100/90 transition-colors duration-150',
                            isHovered
                              ? 'bg-indigo-50/40'
                              : isSummary
                                ? 'bg-slate-50/45'
                                : undefined,
                          )}
                        />
                      );
                    })}
                  </div>

                  {/* Today Soft Dashed Vertical Indicator */}
                  {showTodayLine && todayX !== null && (
                    <div
                      aria-hidden="true"
                      style={{ left: todayX - 0.75, ...TODAY_DASH_LINE_STYLE }}
                      className="pointer-events-none absolute inset-y-0 z-10"
                    >
                      <span className="absolute -left-[2.25px] -top-[2px] h-1.5 w-1.5 rounded-full bg-rose-500 ring-2 ring-rose-500/20" />
                    </div>
                  )}

                  {/* Rounded Orthogonal Dependency SVG Layer */}
                  {showDependencies && sortedDependencyPaths.length > 0 && (
                    <svg
                      width={scale.totalWidth}
                      height={visibleRows.length * safeRowHeight}
                      className="pointer-events-none absolute inset-0 z-[15] overflow-visible"
                    >
                      <defs>
                        <marker
                          id={`gantt-arrow-${markerId}`}
                          viewBox="0 0 10 10"
                          refX="7"
                          refY="5"
                          markerWidth="6.5"
                          markerHeight="6.5"
                          orient="auto-start-reverse"
                        >
                          <path d="M 0.5 1.5 L 7.8 5 L 0.5 8.5 L 2.3 5 Z" fill="#94a3b8" />
                        </marker>
                        <marker
                          id={`gantt-arrow-active-${markerId}`}
                          viewBox="0 0 10 10"
                          refX="7"
                          refY="5"
                          markerWidth="7"
                          markerHeight="7"
                          orient="auto-start-reverse"
                        >
                          <path d="M 0.5 1.5 L 7.8 5 L 0.5 8.5 L 2.3 5 Z" fill="#4f46e5" />
                        </marker>
                      </defs>
                      {sortedDependencyPaths.map((edge) => {
                        const isHighlighted =
                          hoveredTaskId === edge.fromId || hoveredTaskId === edge.toId;
                        const opacity = isHighlighted
                          ? 1
                          : hasActiveDependencyHighlight
                            ? 0.28
                            : 0.72;
                        return (
                          <path
                            key={edge.key}
                            d={edge.d}
                            fill="none"
                            stroke={isHighlighted ? '#4f46e5' : '#94a3b8'}
                            strokeOpacity={opacity}
                            strokeWidth={isHighlighted ? 2 : 1.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            markerEnd={
                              isHighlighted
                                ? `url(#gantt-arrow-active-${markerId})`
                                : `url(#gantt-arrow-${markerId})`
                            }
                            style={{ transition: 'stroke 150ms ease, stroke-opacity 150ms ease' }}
                          />
                        );
                      })}
                    </svg>
                  )}

                  {/* Task Bars, Summary Brackets & Milestone Nodes */}
                  {rowLayouts.list.map(
                    ({
                      row,
                      index,
                      planStart,
                      planEnd,
                      planRect,
                      actualRect,
                      hasDualBar,
                      isMilestone,
                      isSummary,
                      progress,
                      palette,
                      milestoneX,
                    }) => {
                      const { task } = row;
                      const isHovered = hoveredTaskId === task.id;
                      const isPending = Boolean(optimisticDates[task.id]);
                      const isDragging = dragState?.activated && dragState.taskId === task.id;
                      const canEditTask = editable && !task.disabled && !isPending;
                      const rowTop = index * safeRowHeight;
                      const assigneeInitial = getAssigneeInitial(task.assignee);

                      const handleClickBar = () => {
                        if (suppressClickTaskRef.current === task.id) return;
                        onTaskClick?.(task);
                      };

                      /* ── 1. Milestone Node ─────────────────────────────────── */
                      if (isMilestone) {
                        return (
                          <div
                            key={task.id}
                            style={{ top: rowTop, height: safeRowHeight }}
                            onMouseEnter={() => setHoveredTaskId(task.id)}
                            onMouseLeave={() => {
                              setHoveredTaskId((prev) => (prev === task.id ? null : prev));
                              hideBarTooltip(task.id);
                            }}
                            className="absolute inset-x-0 z-20"
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label={`${task.name} 里程碑 ${toDateKey(planStart)}`}
                              onClick={handleClickBar}
                              onMouseEnter={(e) => showBarTooltip(task.id, e)}
                              onMouseLeave={() => hideBarTooltip(task.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleClickBar();
                                }
                              }}
                              onPointerDown={(e) =>
                                handleBarPointerDown(e, task, planStart, planEnd, 'move')
                              }
                              onPointerMove={(e) => handleBarPointerMove(e, true)}
                              onPointerUp={(e) => handleBarPointerUp(e, task)}
                              onPointerCancel={handleBarPointerCancel}
                              style={{ left: milestoneX - 12, top: safeRowHeight / 2 - 12 }}
                              className={cx(
                                'group/mile absolute flex h-6 w-6 items-center justify-center select-none touch-none',
                                canEditTask
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : onTaskClick
                                    ? 'cursor-pointer'
                                    : 'cursor-default',
                              )}
                            >
                              {/* Soft Double-Ring Outer Halo */}
                              <span
                                aria-hidden="true"
                                style={{
                                  backgroundColor: palette.haloBg,
                                  boxShadow: `0 0 0 1px ${palette.haloRing}`,
                                }}
                                className={cx(
                                  'absolute h-6 w-6 rounded-full transition-transform duration-150',
                                  isHovered || isDragging ? 'scale-110' : 'scale-100',
                                )}
                              />
                              {/* Inner Rotated Rounded Diamond */}
                              <span
                                style={{
                                  backgroundColor: palette.dot,
                                  boxShadow: palette.shadow,
                                }}
                                className={cx(
                                  'relative h-3.5 w-3.5 rotate-45 rounded-[3px] ring-2 ring-white transition-transform duration-150',
                                  isDragging && 'scale-125',
                                  isHovered && !isDragging && 'scale-110',
                                )}
                              />
                            </div>

                            {/* Optional Actual Milestone Drift Marker */}
                            {actualRect &&
                              toDateKey(actualRect.start) !== toDateKey(planStart) && (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    left: actualRect.left + scale.dayWidth / 2 - 4,
                                    top: safeRowHeight / 2 + 7,
                                  }}
                                  className={cx(
                                    'pointer-events-none absolute h-2 w-2 rotate-45 rounded-[1px] ring-1 ring-white shadow-sm',
                                    actualRect.isDelayed ? 'bg-rose-500' : 'bg-emerald-500',
                                  )}
                                />
                              )}

                            {/* Lightweight Right Milestone Title */}
                            <div
                              style={{ left: milestoneX + 18, top: safeRowHeight / 2 }}
                              className="pointer-events-none absolute -translate-y-1/2 flex items-center gap-1.5 whitespace-nowrap rounded bg-white/85 px-1.5 py-0.5 backdrop-blur-[1px]"
                            >
                              <span className="text-[11px] font-medium text-slate-700">
                                {isDragging ? toDateKey(dragState.previewStart) : task.name}
                              </span>
                              {!isDragging && (
                                <span className="text-[10px] font-medium tabular-nums text-slate-400">
                                  {formatShortDate(planStart)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      /* ── 2. Parent Summary Bar (Bracket Cap Style) ─────────── */
                      if (isSummary) {
                        const summaryBarHeight = 7;
                        const summaryTop = Math.floor((safeRowHeight - 13) / 2);

                        return (
                          <div
                            key={task.id}
                            style={{ top: rowTop, height: safeRowHeight }}
                            onMouseEnter={() => setHoveredTaskId(task.id)}
                            onMouseLeave={() => {
                              setHoveredTaskId((prev) => (prev === task.id ? null : prev));
                              hideBarTooltip(task.id);
                            }}
                            className="absolute inset-x-0 z-20"
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label={`${task.name} 汇总 ${toDateKey(planStart)} 至 ${toDateKey(planEnd)}`}
                              onClick={handleClickBar}
                              onMouseEnter={(e) => showBarTooltip(task.id, e)}
                              onMouseLeave={() => hideBarTooltip(task.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleClickBar();
                                }
                              }}
                              onPointerDown={(e) =>
                                handleBarPointerDown(e, task, planStart, planEnd, 'move')
                              }
                              onPointerMove={(e) => handleBarPointerMove(e, false)}
                              onPointerUp={(e) => handleBarPointerUp(e, task)}
                              onPointerCancel={handleBarPointerCancel}
                              style={{
                                left: planRect.left,
                                width: planRect.width,
                                top: summaryTop,
                                height: summaryBarHeight + 6,
                              }}
                              className={cx(
                                'group/bar absolute select-none touch-none',
                                canEditTask
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : onTaskClick
                                    ? 'cursor-pointer'
                                    : 'cursor-default',
                                isPending && 'opacity-70',
                              )}
                            >
                              {/* Thin Dark Top Horizontal Beam */}
                              <div
                                style={{ height: summaryBarHeight }}
                                className={cx(
                                  'relative w-full overflow-hidden rounded-t-[3px] bg-slate-300/95 transition-shadow duration-150',
                                  isHovered && 'shadow-[0_2px_6px_rgba(15,23,42,0.16)]',
                                  isDragging && 'ring-2 ring-indigo-500/40',
                                )}
                              >
                                <div
                                  style={{
                                    width: `${progress}%`,
                                    background:
                                      'linear-gradient(90deg, #334155 0%, #1e293b 100%)',
                                  }}
                                  className="h-full transition-[width] duration-200"
                                />
                              </div>

                              {/* Left & Right Downward Pointed Bracket Caps */}
                              <svg
                                width="8"
                                height="6"
                                viewBox="0 0 8 6"
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0"
                                style={{ top: summaryBarHeight }}
                              >
                                <path
                                  d="M 0 0 L 8 0 L 0 6 Z"
                                  fill={progress > 0 ? '#1e293b' : '#475569'}
                                />
                              </svg>
                              <svg
                                width="8"
                                height="6"
                                viewBox="0 0 8 6"
                                aria-hidden="true"
                                className="pointer-events-none absolute right-0"
                                style={{ top: summaryBarHeight }}
                              >
                                <path
                                  d="M 0 0 L 8 0 L 8 6 Z"
                                  fill={progress >= 100 ? '#1e293b' : '#64748b'}
                                />
                              </svg>

                              {/* Live Drag Date Tooltip */}
                              {isDragging && (
                                <div className="pointer-events-none absolute -top-8 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-medium tabular-nums text-white shadow-lg">
                                  {toDateKey(dragState.previewStart)} ~{' '}
                                  {toDateKey(dragState.previewEnd)} (
                                  {diffDays(dragState.previewStart, dragState.previewEnd) + 1}天)
                                </div>
                              )}
                            </div>

                            {/* External Right Progress Percentage for Summary */}
                            {!isDragging && progress > 0 && (
                              <span
                                style={{
                                  left: planRect.left + planRect.width + 10,
                                  top: safeRowHeight / 2,
                                }}
                                className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap text-[11px] font-semibold tabular-nums text-slate-500"
                              >
                                {progress}%
                              </span>
                            )}
                          </div>
                        );
                      }

                      /* ── 3. Subtask Capsule Bar (+ Optional 3px Baseline) ──── */
                      const useActualAsPrimary = hasDualBar && actualRect && !isDragging;
                      const mainRect = useActualAsPrimary ? actualRect : planRect;
                      const mainBarHeight = useActualAsPrimary ? 20 : 24;
                      const mainBarTop = useActualAsPrimary
                        ? Math.max(5, Math.floor((safeRowHeight - 26) / 2))
                        : Math.floor((safeRowHeight - mainBarHeight) / 2);

                      const rightMetaLeft =
                        Math.max(
                          mainRect.left + mainRect.width,
                          useActualAsPrimary ? planRect.left + planRect.width : 0,
                        ) + 12;

                      return (
                        <div
                          key={task.id}
                          style={{ top: rowTop, height: safeRowHeight }}
                          onMouseEnter={() => setHoveredTaskId(task.id)}
                          onMouseLeave={() => {
                            setHoveredTaskId((prev) => (prev === task.id ? null : prev));
                            hideBarTooltip(task.id);
                          }}
                          className="absolute inset-x-0 z-20"
                        >
                          {/* Main Task Capsule Bar */}
                          <div
                            role="button"
                            tabIndex={0}
                            aria-label={`${task.name} ${toDateKey(planStart)} 至 ${toDateKey(planEnd)}`}
                            onClick={handleClickBar}
                            onMouseEnter={(e) => showBarTooltip(task.id, e)}
                            onMouseLeave={() => hideBarTooltip(task.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleClickBar();
                              }
                            }}
                            onPointerDown={(e) =>
                              handleBarPointerDown(e, task, planStart, planEnd, 'move')
                            }
                            onPointerMove={(e) => handleBarPointerMove(e, false)}
                            onPointerUp={(e) => handleBarPointerUp(e, task)}
                            onPointerCancel={handleBarPointerCancel}
                            style={{
                              left: mainRect.left,
                              width: mainRect.width,
                              top: mainBarTop,
                              height: mainBarHeight,
                            }}
                            className={cx(
                              'group/bar absolute select-none touch-none',
                              canEditTask
                                ? 'cursor-grab active:cursor-grabbing'
                                : onTaskClick
                                  ? 'cursor-pointer'
                                  : 'cursor-default',
                              isDragging && 'z-30',
                              isPending && 'opacity-70',
                            )}
                          >
                            {/* Dual-Layer Rounded Capsule (Track + Progress + Subtle Ring/Shadow) */}
                            <div
                              style={{
                                backgroundColor: palette.track,
                                boxShadow: isDragging
                                  ? `inset 0 0 0 1.5px ${palette.ringHover}, 0 6px 16px -4px rgba(15, 23, 42, 0.22)`
                                  : isHovered
                                    ? `inset 0 0 0 1px ${palette.ringHover}, 0 2px 8px -2px rgba(15, 23, 42, 0.14)`
                                    : `inset 0 0 0 1px ${palette.ring}, ${palette.shadow}`,
                              }}
                              className="relative h-full w-full overflow-hidden rounded-md transition-shadow duration-150"
                            >
                              {progress > 0 && (
                                <div
                                  style={{
                                    width: `${progress}%`,
                                    background: `linear-gradient(90deg, ${palette.progressFrom} 0%, ${palette.progressTo} 100%)`,
                                  }}
                                  className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-200"
                                />
                              )}
                            </div>

                            {/* Hover-Only Left & Right Resize Handles */}
                            {canEditTask && (
                              <>
                                <div
                                  aria-label="调整开始日期"
                                  onPointerDown={(e) =>
                                    handleBarPointerDown(
                                      e,
                                      task,
                                      planStart,
                                      planEnd,
                                      'resize-start',
                                    )
                                  }
                                  onPointerMove={(e) => handleBarPointerMove(e, false)}
                                  onPointerUp={(e) => handleBarPointerUp(e, task)}
                                  onPointerCancel={handleBarPointerCancel}
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute -left-1 inset-y-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
                                >
                                  <span
                                    aria-hidden="true"
                                    className={cx(
                                      'h-3 w-[3px] rounded-full bg-white/95 shadow-[0_0_0_1px_rgba(15,23,42,0.22)] transition-all duration-150',
                                      isDragging && dragState?.mode === 'resize-start'
                                        ? 'scale-y-100 opacity-100'
                                        : 'scale-y-75 opacity-0 group-hover/bar:scale-y-100 group-hover/bar:opacity-100',
                                    )}
                                  />
                                </div>
                                <div
                                  aria-label="调整结束日期"
                                  onPointerDown={(e) =>
                                    handleBarPointerDown(
                                      e,
                                      task,
                                      planStart,
                                      planEnd,
                                      'resize-end',
                                    )
                                  }
                                  onPointerMove={(e) => handleBarPointerMove(e, false)}
                                  onPointerUp={(e) => handleBarPointerUp(e, task)}
                                  onPointerCancel={handleBarPointerCancel}
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute -right-1 inset-y-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
                                >
                                  <span
                                    aria-hidden="true"
                                    className={cx(
                                      'h-3 w-[3px] rounded-full bg-white/95 shadow-[0_0_0_1px_rgba(15,23,42,0.22)] transition-all duration-150',
                                      isDragging && dragState?.mode === 'resize-end'
                                        ? 'scale-y-100 opacity-100'
                                        : 'scale-y-75 opacity-0 group-hover/bar:scale-y-100 group-hover/bar:opacity-100',
                                    )}
                                  />
                                </div>
                              </>
                            )}

                            {/* Live Drag Date Badge */}
                            {isDragging && (
                              <div className="pointer-events-none absolute -top-8 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-medium tabular-nums text-white shadow-lg">
                                {toDateKey(dragState.previewStart)} ~{' '}
                                {toDateKey(dragState.previewEnd)} (
                                {diffDays(dragState.previewStart, dragState.previewEnd) + 1}天)
                              </div>
                            )}
                          </div>

                          {/* 3px Sleek Planned Baseline Strip directly beneath Actual Bar */}
                          {useActualAsPrimary && (
                            <div
                              aria-hidden="true"
                              style={{
                                left: planRect.left,
                                width: planRect.width,
                                top: mainBarTop + mainBarHeight + 3,
                                height: 3,
                                ...BASELINE_STRIP_STYLE,
                              }}
                              className="pointer-events-none absolute rounded-full"
                            >
                              <span className="absolute -top-[1px] left-0 h-[5px] w-[1.5px] rounded-full bg-slate-400/80" />
                              <span className="absolute -top-[1px] right-0 h-[5px] w-[1.5px] rounded-full bg-slate-400/80" />
                            </div>
                          )}

                          {/* External Right Metadata: Assignee Initial Micro-Badge + Progress % */}
                          {!isDragging && (assigneeInitial || progress > 0) && (
                            <div
                              style={{
                                left: rightMetaLeft,
                                top: mainBarTop + mainBarHeight / 2,
                              }}
                              className="pointer-events-none absolute -translate-y-1/2 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              {assigneeInitial && (
                                <span
                                  style={{
                                    backgroundColor: palette.badgeBg,
                                    color: palette.badgeText,
                                    boxShadow: `inset 0 0 0 1px ${palette.ring}`,
                                  }}
                                  className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] font-semibold leading-none"
                                >
                                  {assigneeInitial}
                                </span>
                              )}
                              {progress > 0 && (
                                <span
                                  className={cx(
                                    'text-[11px] font-medium tabular-nums',
                                    actualRect?.isDelayed
                                      ? 'text-rose-500'
                                      : progress >= 100
                                        ? 'text-emerald-600'
                                        : 'text-slate-500',
                                  )}
                                >
                                  {progress}%
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            ) : (
              /* Empty State */
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-slate-400">
                <Inbox className="h-9 w-9 stroke-[1.5] text-slate-300" aria-hidden="true" />
                <span className="text-sm">{emptyText}</span>
              </div>
            )}
          </div>
        </div>

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
              <span>甘特图加载中...</span>
            </div>
          </div>
        )}
      </div>

      {/* Floating Hover Detail Card (Viewport Overflow Protected) */}
      {hoveredLayout && !dragState?.activated && (
        <div
          ref={tooltipRef}
          role="tooltip"
          style={{
            left: tooltipPos.left,
            top: tooltipPos.top,
            width: TOOLTIP_WIDTH,
            opacity: tooltipPos.visible ? 1 : 0,
          }}
          className="pointer-events-none fixed z-50 rounded-xl border border-slate-200/90 bg-white p-3 text-xs text-slate-700 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.18),0_4px_12px_-4px_rgba(15,23,42,0.08)] transition-opacity duration-100"
        >
          {/* Card Header: Indicator + Title + Status Pill */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              {hoveredLayout.isMilestone ? (
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]"
                  style={{ backgroundColor: hoveredLayout.palette.dot }}
                />
              ) : hoveredLayout.isSummary ? (
                <FolderKanban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
              ) : (
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: hoveredLayout.palette.dot }}
                />
              )}
              <span className="line-clamp-2 text-[12px] font-semibold leading-snug text-slate-900">
                {hoveredLayout.row.task.name}
              </span>
            </div>

            {(hoveredLayout.row.task.statusLabel ||
              hoveredLayout.isMilestone ||
              hoveredLayout.isSummary) && (
              <span
                style={{
                  backgroundColor: hoveredLayout.isSummary
                    ? '#F1F5F9'
                    : hoveredLayout.palette.badgeBg,
                  color: hoveredLayout.isSummary ? '#334155' : hoveredLayout.palette.badgeText,
                }}
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
              >
                {hoveredLayout.row.task.statusLabel ??
                  (hoveredLayout.isMilestone ? '里程碑' : '阶段汇总')}
              </span>
            )}
          </div>

          {/* Primary Date Range & Duration */}
          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {hoveredLayout.isMilestone
                ? toDateKey(hoveredLayout.planStart)
                : `${toDateKey(hoveredLayout.planStart)} → ${toDateKey(hoveredLayout.planEnd)}`}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">
              {hoveredLayout.isMilestone
                ? '里程碑节点'
                : `${hoveredLayout.planRect.durationDays} 天`}
            </span>
          </div>

          {/* Progress Bar Row */}
          {!hoveredLayout.isMilestone && (
            <div className="mt-2 flex items-center gap-2 text-[11px]">
              <span className="shrink-0 text-slate-400">完成进度</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{
                    width: `${hoveredLayout.progress}%`,
                    backgroundColor: hoveredLayout.isSummary
                      ? '#334155'
                      : hoveredLayout.palette.dot,
                  }}
                  className="h-full rounded-full"
                />
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                {hoveredLayout.progress}%
              </span>
            </div>
          )}

          {/* Plan vs Actual Baseline Comparison Block */}
          {hoveredLayout.actualRect && (
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span
                    className="inline-block h-[3px] w-3 rounded-full"
                    style={BASELINE_STRIP_STYLE}
                  />
                  计划基准
                </span>
                <span className="tabular-nums text-slate-600">
                  {formatShortDate(hoveredLayout.planStart)} ~{' '}
                  {formatShortDate(hoveredLayout.planEnd)} ({hoveredLayout.planRect.durationDays}天)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span
                    className={cx(
                      'inline-block h-2 w-3 rounded-[2px]',
                      hoveredLayout.actualRect.isDelayed ? 'bg-rose-500' : 'bg-emerald-500',
                    )}
                  />
                  实际执行
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-700">
                  <span>
                    {formatShortDate(hoveredLayout.actualRect.start)} ~{' '}
                    {formatShortDate(hoveredLayout.actualRect.end)}
                  </span>
                  <span
                    className={cx(
                      'rounded-full px-1.5 py-[1px] text-[10px] font-medium',
                      hoveredLayout.actualRect.varianceDays > 0
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-emerald-50 text-emerald-700',
                    )}
                  >
                    {hoveredLayout.actualRect.varianceDays > 0
                      ? `延期 +${hoveredLayout.actualRect.varianceDays}天`
                      : hoveredLayout.actualRect.varianceDays < 0
                        ? `提前 ${Math.abs(hoveredLayout.actualRect.varianceDays)}天`
                        : '按期'}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Optional Assignee & Code Footer */}
          {(hoveredLayout.row.task.assignee || hoveredLayout.row.task.code) && (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
              {hoveredLayout.row.task.assignee ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-500">
                  <span
                    style={{
                      backgroundColor: hoveredLayout.palette.badgeBg,
                      color: hoveredLayout.palette.badgeText,
                    }}
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold"
                  >
                    {getAssigneeInitial(hoveredLayout.row.task.assignee)}
                  </span>
                  <span className="truncate">{hoveredLayout.row.task.assignee}</span>
                </span>
              ) : (
                <span />
              )}
              {hoveredLayout.row.task.code && (
                <span className="shrink-0 font-mono text-slate-400">
                  {hoveredLayout.row.task.code}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
