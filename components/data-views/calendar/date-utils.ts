import type {
  CalendarEvent,
  CalendarRange,
  CalendarViewMode,
  CalendarWeekStart,
} from './types';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'] as const;

function pad2(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

/**
 * 时区安全日期解析：
 * - YYYY-MM-DD 纯日期按本地零点构造，避免 new Date('YYYY-MM-DD') 按 UTC 解析导致跨时区漂移一天
 * - 完整 ISO 时间字符串或 Date 对象正常解析并克隆
 */
export function parseCalendarDate(input: Date | string): Date {
  if (input instanceof Date) {
    return new Date(input.getTime());
  }
  const trimmed = input.trim();
  const match = DATE_ONLY_PATTERN.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return startOfDay(new Date());
  }
  return parsed;
}

export function isDateOnlyString(input: Date | string): boolean {
  return typeof input === 'string' && DATE_ONLY_PATTERN.test(input.trim());
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

export function addWeeks(date: Date, weeks: number): Date {
  return addDays(date, weeks * 7);
}

/** 按自然月偏移并收敛月末天数（如 1月31日 + 1月 => 2月28/29日） */
export function addMonths(date: Date, months: number): Date {
  const targetYear = date.getFullYear();
  const targetMonth = date.getMonth() + months;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(date.getDate(), maxDay);
  return new Date(
    targetYear,
    targetMonth,
    clampedDay,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
}

export function startOfWeek(date: Date, weekStartsOn: CalendarWeekStart = 1): Date {
  const day = date.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  return startOfDay(addDays(date, -diff));
}

/** 固定返回 42 天（6 行 × 7 列）月视图网格日期 */
export function getMonthGridDates(
  anchorDate: Date,
  weekStartsOn: CalendarWeekStart = 1,
): Date[] {
  const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const gridStart = startOfWeek(firstOfMonth, weekStartsOn);
  const dates: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    dates.push(addDays(gridStart, i));
  }
  return dates;
}

/** 返回包含锚点日期的 7 天周视图日期 */
export function getWeekDates(
  anchorDate: Date,
  weekStartsOn: CalendarWeekStart = 1,
): Date[] {
  const weekStart = startOfWeek(anchorDate, weekStartsOn);
  const dates: Date[] = [];
  for (let i = 0; i < 7; i += 1) {
    dates.push(addDays(weekStart, i));
  }
  return dates;
}

/** 计算当前视图的起止日期范围（月视图覆盖 6×7 完整网格含首尾跨月日期） */
export function getViewRange(
  anchorDate: Date,
  view: CalendarViewMode,
  weekStartsOn: CalendarWeekStart = 1,
): CalendarRange {
  if (view === 'month') {
    const grid = getMonthGridDates(anchorDate, weekStartsOn);
    const start = startOfDay(grid[0]);
    const end = endOfDay(grid[grid.length - 1]);
    return {
      start,
      end,
      startKey: toDateKey(start),
      endKey: toDateKey(end),
      view,
    };
  }

  if (view === 'week') {
    const week = getWeekDates(anchorDate, weekStartsOn);
    const start = startOfDay(week[0]);
    const end = endOfDay(week[6]);
    return {
      start,
      end,
      startKey: toDateKey(start),
      endKey: toDateKey(end),
      view,
    };
  }

  const start = startOfDay(anchorDate);
  const end = endOfDay(anchorDate);
  return {
    start,
    end,
    startKey: toDateKey(start),
    endKey: toDateKey(end),
    view,
  };
}

export function getWeekdayLabels(weekStartsOn: CalendarWeekStart = 1): string[] {
  if (weekStartsOn === 1) {
    return ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  }
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
}

export function getWeekdayShort(date: Date): string {
  return `周${WEEKDAY_CN[date.getDay()]}`;
}

export function formatTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatFullDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${getWeekdayShort(date)}`;
}

export function formatPeriodTitle(
  anchorDate: Date,
  view: CalendarViewMode,
  weekStartsOn: CalendarWeekStart = 1,
): string {
  if (view === 'month') {
    return `${anchorDate.getFullYear()}年${anchorDate.getMonth() + 1}月`;
  }
  if (view === 'week') {
    const days = getWeekDates(anchorDate, weekStartsOn);
    const first = days[0];
    const last = days[6];
    if (first.getFullYear() !== last.getFullYear()) {
      return `${first.getFullYear()}年${first.getMonth() + 1}月${first.getDate()}日 - ${last.getFullYear()}年${last.getMonth() + 1}月${last.getDate()}日`;
    }
    if (first.getMonth() !== last.getMonth()) {
      return `${first.getFullYear()}年${first.getMonth() + 1}月${first.getDate()}日 - ${last.getMonth() + 1}月${last.getDate()}日`;
    }
    return `${first.getFullYear()}年${first.getMonth() + 1}月${first.getDate()}日 - ${last.getDate()}日`;
  }
  return formatFullDate(anchorDate);
}

export interface NormalizedCalendarEvent<T extends CalendarEvent = CalendarEvent> {
  raw: T;
  startDate: Date;
  endDate: Date;
  isAllDay: boolean;
  isMultiDay: boolean;
  timeText: string;
}

export function normalizeCalendarEvent<T extends CalendarEvent>(
  event: T,
): NormalizedCalendarEvent<T> {
  const startDate = parseCalendarDate(event.start);
  const rawEnd = event.end !== undefined ? parseCalendarDate(event.end) : startDate;
  const endDate = rawEnd.getTime() < startDate.getTime() ? startDate : rawEnd;

  const implicitAllDay =
    isDateOnlyString(event.start) && (event.end === undefined || isDateOnlyString(event.end));
  const isAllDay = event.allDay ?? implicitAllDay;
  const isMultiDay = !isSameDay(startDate, endDate);

  let timeText = '全天';
  if (!isAllDay) {
    if (event.end === undefined || startDate.getTime() === endDate.getTime()) {
      timeText = formatTime(startDate);
    } else if (isMultiDay) {
      timeText = `${startDate.getMonth() + 1}/${startDate.getDate()} ${formatTime(startDate)} - ${endDate.getMonth() + 1}/${endDate.getDate()} ${formatTime(endDate)}`;
    } else {
      timeText = `${formatTime(startDate)} - ${formatTime(endDate)}`;
    }
  } else if (isMultiDay) {
    timeText = `${startDate.getMonth() + 1}/${startDate.getDate()} - ${endDate.getMonth() + 1}/${endDate.getDate()} 全天`;
  }

  return {
    raw: event,
    startDate,
    endDate,
    isAllDay,
    isMultiDay,
    timeText,
  };
}

/**
 * 将事件列表按可见日期范围展开映射到 YYYY-MM-DD 桶中，
 * 单日内按「全天优先 -> 开始时间升序 -> 标题」稳定排序。
 */
export function groupEventsByDateKey<T extends CalendarEvent>(
  events: ReadonlyArray<T>,
  rangeStart: Date,
  rangeEnd: Date,
): Map<string, Array<NormalizedCalendarEvent<T>>> {
  const buckets = new Map<string, Array<NormalizedCalendarEvent<T>>>();
  const clampedMinDay = startOfDay(rangeStart);
  const clampedMaxDay = startOfDay(rangeEnd);

  for (const event of events) {
    const normalized = normalizeCalendarEvent(event);
    const eventStartDay = startOfDay(normalized.startDate);
    const eventEndDay = startOfDay(normalized.endDate);

    if (
      eventEndDay.getTime() < clampedMinDay.getTime() ||
      eventStartDay.getTime() > clampedMaxDay.getTime()
    ) {
      continue;
    }

    const iterStart =
      eventStartDay.getTime() < clampedMinDay.getTime() ? clampedMinDay : eventStartDay;
    const iterEnd =
      eventEndDay.getTime() > clampedMaxDay.getTime() ? clampedMaxDay : eventEndDay;

    for (
      let cursor = iterStart;
      cursor.getTime() <= iterEnd.getTime();
      cursor = addDays(cursor, 1)
    ) {
      const key = toDateKey(cursor);
      const list = buckets.get(key);
      if (list) {
        list.push(normalized);
      } else {
        buckets.set(key, [normalized]);
      }
    }
  }

  for (const list of buckets.values()) {
    list.sort((a, b) => {
      if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
      const diff = a.startDate.getTime() - b.startDate.getTime();
      if (diff !== 0) return diff;
      return a.raw.title.localeCompare(b.raw.title, 'zh-CN');
    });
  }

  return buckets;
}
