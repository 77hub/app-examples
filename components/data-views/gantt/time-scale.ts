import type { GanttTask, GanttZoomLevel } from './types';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

export const ZOOM_DAY_WIDTH: Record<GanttZoomLevel, number> = {
  day: 40,
  week: 20,
  month: 7.5,
  quarter: 3,
};

function pad2(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

/** 时区安全日期解析并归一化到本地当天零点 */
export function parseGanttDate(input: Date | string): Date {
  if (input instanceof Date) {
    return new Date(input.getFullYear(), input.getMonth(), input.getDate(), 0, 0, 0, 0);
  }
  const trimmed = input.trim();
  const match = DATE_ONLY_PATTERN.exec(trimmed);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatShortDate(date: Date): string {
  return `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0);
}

/** 计算两个本地零点日期相差的整天数（避免夏令时 23/25 小时偏移） */
export function diffDays(start: Date, end: Date): number {
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((utcEnd - utcStart) / MS_PER_DAY);
}

export function isWeekend(date: Date): boolean {
  const d = date.getDay();
  return d === 0 || d === 6;
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 0, 0, 0, 0);
}

export function startOfQuarter(date: Date): Date {
  const quarterMonth = Math.floor(date.getMonth() / 3) * 3;
  return new Date(date.getFullYear(), quarterMonth, 1, 0, 0, 0, 0);
}

export function endOfQuarter(date: Date): Date {
  const quarterEndMonth = Math.floor(date.getMonth() / 3) * 3 + 3;
  return new Date(date.getFullYear(), quarterEndMonth, 0, 0, 0, 0, 0);
}

export function startOfMondayWeek(date: Date): Date {
  const diff = (date.getDay() + 6) % 7;
  return addDays(date, -diff);
}

export interface TimelineCell {
  key: string;
  label: string;
  subLabel?: string;
  left: number;
  width: number;
  isWeekend?: boolean;
  isToday?: boolean;
}

export interface TimelineBand {
  key: string;
  left: number;
  width: number;
}

export interface TimelineScale {
  rangeStart: Date;
  rangeEnd: Date;
  totalDays: number;
  dayWidth: number;
  totalWidth: number;
  topCells: TimelineCell[];
  bottomCells: TimelineCell[];
  /** 合并相邻周末日（周六+周日）后的非工作日高亮列带 */
  weekendBands: TimelineBand[];
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * 将正交折线路径转换为带圆角（二次贝塞尔 Q）的 SVG path。
 * 自动去重共线点并按相邻线段一半长度裁剪圆角半径，杜绝过冲或毛刺。
 */
export function buildRoundedOrthogonalPath(
  rawPoints: ReadonlyArray<Point2D>,
  radius = 6,
): string {
  if (rawPoints.length === 0) return '';
  if (rawPoints.length === 1) return `M ${rawPoints[0].x} ${rawPoints[0].y}`;

  const deduped: Point2D[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i += 1) {
    const prev = deduped[deduped.length - 1];
    const curr = rawPoints[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) > 0.5) {
      deduped.push(curr);
    }
  }
  if (deduped.length < 2) return `M ${deduped[0].x} ${deduped[0].y}`;

  const pts: Point2D[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i += 1) {
    const prev = pts[pts.length - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];
    const cross =
      (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
    if (Math.abs(cross) > 0.5) {
      pts.push(curr);
    }
  }
  pts.push(deduped[deduped.length - 1]);

  const fmt = (n: number) => Number(n.toFixed(2));
  if (pts.length === 2) {
    return `M ${fmt(pts[0].x)} ${fmt(pts[0].y)} L ${fmt(pts[1].x)} ${fmt(pts[1].y)}`;
  }

  const cmds: string[] = [`M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`];

  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1);

    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2);

    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.5) {
      cmds.push(`L ${fmt(curr.x)} ${fmt(curr.y)}`);
      continue;
    }

    const ax = curr.x - (dx1 / len1) * r;
    const ay = curr.y - (dy1 / len1) * r;
    const bx = curr.x + (dx2 / len2) * r;
    const by = curr.y + (dy2 / len2) * r;

    cmds.push(`L ${fmt(ax)} ${fmt(ay)} Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(bx)} ${fmt(by)}`);
  }

  const last = pts[pts.length - 1];
  cmds.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return cmds.join(' ');
}

export function resolveTimelineRange(
  tasks: ReadonlyArray<GanttTask>,
  zoom: GanttZoomLevel,
  explicitStart?: Date | string,
  explicitEnd?: Date | string,
): { start: Date; end: Date } {
  const today = parseGanttDate(new Date());

  let minDate: Date | null = explicitStart !== undefined ? parseGanttDate(explicitStart) : null;
  let maxDate: Date | null = explicitEnd !== undefined ? parseGanttDate(explicitEnd) : null;

  if (!minDate || !maxDate) {
    let inferredMin: Date | null = null;
    let inferredMax: Date | null = null;

    const consider = (d: Date) => {
      if (!inferredMin || d.getTime() < inferredMin.getTime()) inferredMin = d;
      if (!inferredMax || d.getTime() > inferredMax.getTime()) inferredMax = d;
    };

    for (const task of tasks) {
      consider(parseGanttDate(task.startDate));
      consider(parseGanttDate(task.endDate));
      if (task.actualStartDate) consider(parseGanttDate(task.actualStartDate));
      if (task.actualEndDate) consider(parseGanttDate(task.actualEndDate));
    }

    if (!inferredMin || !inferredMax) {
      inferredMin = addDays(today, -7);
      inferredMax = addDays(today, 30);
    }

    const padDays =
      zoom === 'day' ? 7 : zoom === 'week' ? 12 : zoom === 'month' ? 16 : 40;

    if (!minDate) minDate = addDays(inferredMin, -padDays);
    if (!maxDate) maxDate = addDays(inferredMax, padDays);
  }

  if (maxDate.getTime() < minDate.getTime()) {
    maxDate = addDays(minDate, 14);
  }

  // Align boundaries to clean calendar units per zoom level
  if (zoom === 'week') {
    minDate = startOfMondayWeek(minDate);
    maxDate = addDays(startOfMondayWeek(maxDate), 6);
  } else if (zoom === 'month') {
    minDate = startOfMonth(minDate);
    maxDate = endOfMonth(maxDate);
  } else if (zoom === 'quarter') {
    minDate = startOfQuarter(minDate);
    maxDate = endOfQuarter(maxDate);
  }

  // Ensure a comfortable minimum span so timeline fills viewport nicely
  const minSpanDays =
    zoom === 'day' ? 28 : zoom === 'week' ? 56 : zoom === 'month' ? 120 : 360;
  if (diffDays(minDate, maxDate) + 1 < minSpanDays) {
    maxDate = addDays(minDate, minSpanDays - 1);
    if (zoom === 'month') maxDate = endOfMonth(maxDate);
    if (zoom === 'quarter') maxDate = endOfQuarter(maxDate);
  }

  return { start: minDate, end: maxDate };
}

export function dateToX(date: Date, rangeStart: Date, dayWidth: number): number {
  return diffDays(rangeStart, date) * dayWidth;
}

/** 计算包含起止两天的任务条横坐标与宽度 */
export function barRangeToRect(
  startDate: Date,
  endDate: Date,
  rangeStart: Date,
  dayWidth: number,
): { left: number; width: number; durationDays: number } {
  const safeEnd = endDate.getTime() < startDate.getTime() ? startDate : endDate;
  const durationDays = Math.max(1, diffDays(startDate, safeEnd) + 1);
  const left = dateToX(startDate, rangeStart, dayWidth);
  const width = Math.max(durationDays * dayWidth, 10);
  return { left, width, durationDays };
}

export function deltaPxToDeltaDays(deltaPx: number, dayWidth: number): number {
  if (dayWidth <= 0) return 0;
  return Math.round(deltaPx / dayWidth);
}

/** 生成两层时间刻度（顶层分组 + 底层网格刻度 + 周末列带） */
export function buildTimelineScale(
  rangeStart: Date,
  rangeEnd: Date,
  zoom: GanttZoomLevel,
): TimelineScale {
  const dayWidth = ZOOM_DAY_WIDTH[zoom];
  const totalDays = Math.max(1, diffDays(rangeStart, rangeEnd) + 1);
  const totalWidth = totalDays * dayWidth;
  const todayDate = parseGanttDate(new Date());
  const todayKey = toDateKey(todayDate);

  const topCells: TimelineCell[] = [];
  const bottomCells: TimelineCell[] = [];
  const weekendBands: TimelineBand[] = [];

  // Build coalesced weekend bands (Sat+Sun merged) for day/week/month views
  if (zoom !== 'quarter') {
    let i = 0;
    while (i < totalDays) {
      const d = addDays(rangeStart, i);
      if (isWeekend(d)) {
        const startIdx = i;
        while (i + 1 < totalDays && isWeekend(addDays(rangeStart, i + 1))) {
          i += 1;
        }
        const span = i - startIdx + 1;
        weekendBands.push({
          key: `wknd-${toDateKey(d)}`,
          left: startIdx * dayWidth,
          width: span * dayWidth,
        });
      }
      i += 1;
    }
  }

  const pushMonthTopCells = () => {
    let cursor = startOfMonth(rangeStart);
    while (cursor.getTime() <= rangeEnd.getTime()) {
      const mStart = cursor.getTime() < rangeStart.getTime() ? rangeStart : cursor;
      const mEndRaw = endOfMonth(cursor);
      const mEnd = mEndRaw.getTime() > rangeEnd.getTime() ? rangeEnd : mEndRaw;
      const days = diffDays(mStart, mEnd) + 1;
      topCells.push({
        key: `m-${cursor.getFullYear()}-${cursor.getMonth() + 1}`,
        label: `${cursor.getFullYear()}年${cursor.getMonth() + 1}月`,
        left: dateToX(mStart, rangeStart, dayWidth),
        width: days * dayWidth,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
  };

  const pushYearTopCells = () => {
    for (let y = rangeStart.getFullYear(); y <= rangeEnd.getFullYear(); y += 1) {
      const yStartRaw = new Date(y, 0, 1);
      const yEndRaw = new Date(y, 11, 31);
      const yStart = yStartRaw.getTime() < rangeStart.getTime() ? rangeStart : yStartRaw;
      const yEnd = yEndRaw.getTime() > rangeEnd.getTime() ? rangeEnd : yEndRaw;
      const days = diffDays(yStart, yEnd) + 1;
      topCells.push({
        key: `y-${y}`,
        label: `${y}年`,
        left: dateToX(yStart, rangeStart, dayWidth),
        width: days * dayWidth,
      });
    }
  };

  if (zoom === 'day') {
    pushMonthTopCells();
    for (let i = 0; i < totalDays; i += 1) {
      const d = addDays(rangeStart, i);
      const key = toDateKey(d);
      bottomCells.push({
        key,
        label: String(d.getDate()),
        subLabel: WEEKDAY_LABELS[d.getDay()],
        left: i * dayWidth,
        width: dayWidth,
        isWeekend: isWeekend(d),
        isToday: key === todayKey,
      });
    }
  } else if (zoom === 'week') {
    pushMonthTopCells();
    let cursor = startOfMondayWeek(rangeStart);
    while (cursor.getTime() <= rangeEnd.getTime()) {
      const wStart = cursor.getTime() < rangeStart.getTime() ? rangeStart : cursor;
      const wEndRaw = addDays(cursor, 6);
      const wEnd = wEndRaw.getTime() > rangeEnd.getTime() ? rangeEnd : wEndRaw;
      const days = diffDays(wStart, wEnd) + 1;
      const containsToday =
        todayDate.getTime() >= wStart.getTime() && todayDate.getTime() <= wEnd.getTime();
      bottomCells.push({
        key: `w-${toDateKey(wStart)}`,
        label: `${formatShortDate(wStart)} – ${formatShortDate(wEnd)}`,
        left: dateToX(wStart, rangeStart, dayWidth),
        width: days * dayWidth,
        isToday: containsToday,
      });
      cursor = addDays(cursor, 7);
    }
  } else if (zoom === 'month') {
    pushYearTopCells();
    let cursor = startOfMonth(rangeStart);
    while (cursor.getTime() <= rangeEnd.getTime()) {
      const mStart = cursor.getTime() < rangeStart.getTime() ? rangeStart : cursor;
      const mEndRaw = endOfMonth(cursor);
      const mEnd = mEndRaw.getTime() > rangeEnd.getTime() ? rangeEnd : mEndRaw;
      const days = diffDays(mStart, mEnd) + 1;
      const containsToday =
        todayDate.getTime() >= mStart.getTime() && todayDate.getTime() <= mEnd.getTime();
      bottomCells.push({
        key: `bm-${cursor.getFullYear()}-${cursor.getMonth() + 1}`,
        label: `${cursor.getMonth() + 1}月`,
        left: dateToX(mStart, rangeStart, dayWidth),
        width: days * dayWidth,
        isToday: containsToday,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
  } else {
    pushYearTopCells();
    let cursor = startOfQuarter(rangeStart);
    while (cursor.getTime() <= rangeEnd.getTime()) {
      const qStart = cursor.getTime() < rangeStart.getTime() ? rangeStart : cursor;
      const qEndRaw = endOfQuarter(cursor);
      const qEnd = qEndRaw.getTime() > rangeEnd.getTime() ? rangeEnd : qEndRaw;
      const days = diffDays(qStart, qEnd) + 1;
      const quarterNum = Math.floor(cursor.getMonth() / 3) + 1;
      const containsToday =
        todayDate.getTime() >= qStart.getTime() && todayDate.getTime() <= qEnd.getTime();
      bottomCells.push({
        key: `bq-${cursor.getFullYear()}-Q${quarterNum}`,
        label: `Q${quarterNum}`,
        subLabel: `${(quarterNum - 1) * 3 + 1}–${quarterNum * 3}月`,
        left: dateToX(qStart, rangeStart, dayWidth),
        width: days * dayWidth,
        isToday: containsToday,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 1);
    }
  }

  return {
    rangeStart,
    rangeEnd,
    totalDays,
    dayWidth,
    totalWidth,
    topCells,
    bottomCells,
    weekendBands,
  };
}

export interface FlattenedGanttRow<T extends GanttTask = GanttTask> {
  task: T;
  depth: number;
  hasChildren: boolean;
  childCount: number;
  expanded: boolean;
}

/** 将扁平任务数组按 parentId 组织成可见 WBS 行列表（防环且兼容孤儿节点） */
export function buildVisibleGanttRows<T extends GanttTask>(
  tasks: ReadonlyArray<T>,
  collapsedIds: ReadonlySet<string>,
): Array<FlattenedGanttRow<T>> {
  const byId = new Map<string, T>();
  for (const task of tasks) {
    byId.set(task.id, task);
  }

  const childrenMap = new Map<string, T[]>();
  const roots: T[] = [];

  for (const task of tasks) {
    const pid = task.parentId;
    if (pid && pid !== task.id && byId.has(pid)) {
      const list = childrenMap.get(pid);
      if (list) {
        list.push(task);
      } else {
        childrenMap.set(pid, [task]);
      }
    } else {
      roots.push(task);
    }
  }

  const rows: Array<FlattenedGanttRow<T>> = [];
  const visited = new Set<string>();

  const markSubtreeVisited = (nodeId: string) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const children = childrenMap.get(nodeId);
    if (!children) return;
    for (const child of children) {
      markSubtreeVisited(child.id);
    }
  };

  const walk = (node: T, depth: number) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const children = childrenMap.get(node.id) ?? [];
    const hasChildren = children.length > 0;
    const expanded = !collapsedIds.has(node.id);
    rows.push({
      task: node,
      depth,
      hasChildren,
      childCount: children.length,
      expanded,
    });
    if (hasChildren) {
      if (expanded) {
        for (const child of children) {
          walk(child, depth + 1);
        }
      } else {
        for (const child of children) {
          markSubtreeVisited(child.id);
        }
      }
    }
  };

  for (const root of roots) {
    walk(root, 0);
  }
  // Safety pass in case tasks contained an isolated cycle with no root
  for (const task of tasks) {
    if (!visited.has(task.id)) {
      walk(task, 0);
    }
  }

  return rows;
}
