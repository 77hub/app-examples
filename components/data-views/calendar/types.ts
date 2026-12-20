import type { ReactNode } from 'react';

export type CalendarViewMode = 'month' | 'week' | 'day';

export type CalendarWeekStart = 0 | 1;

export type CalendarEventColor =
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'slate'
  | (string & {});

export interface CalendarEvent {
  /** 事件唯一 ID */
  id: string;
  /** 事件标题 */
  title: string;
  /** 开始日期或时间（支持 YYYY-MM-DD、ISO 字符串或 Date） */
  start: Date | string;
  /** 结束日期或时间（省略时默认与 start 同一天） */
  end?: Date | string;
  /** 是否全天事件 */
  allDay?: boolean;
  /** 预设语义色或自定义 CSS 颜色值（如 '#2563eb'） */
  color?: CalendarEventColor;
  /** 可选状态标签（如 '待收款'、'已逾期'、'已完成'） */
  statusLabel?: string;
  /** 可选说明文案（周/日视图及更多弹窗中展示） */
  description?: string;
  /** 可选透传业务数据 */
  meta?: Record<string, unknown>;
}

export interface CalendarRange {
  /** 当前视图可见区间的起始时间（当天 00:00:00.000） */
  start: Date;
  /** 当前视图可见区间的结束时间（当天 23:59:59.999） */
  end: Date;
  /** 起始日期 YYYY-MM-DD，可直接拼装 sdk.data.findMany 过滤条件 */
  startKey: string;
  /** 结束日期 YYYY-MM-DD，可直接拼装 sdk.data.findMany 过滤条件 */
  endKey: string;
  /** 当前视图模式 */
  view: CalendarViewMode;
}

export interface CalendarEventRenderContext {
  view: CalendarViewMode;
  /** 是否为紧凑条目（月视图格内） */
  compact: boolean;
  /** 当前渲染所在日期（YYYY-MM-DD） */
  dateKey: string;
}

export interface CalendarViewProps<T extends CalendarEvent = CalendarEvent> {
  /** 日程事件列表 */
  events: ReadonlyArray<T>;
  /** 受控视图模式；省略时组件内部非受控管理 */
  view?: CalendarViewMode;
  /** 非受控默认视图模式，默认 'month' */
  defaultView?: CalendarViewMode;
  /** 视图模式切换回调 */
  onViewChange?: (view: CalendarViewMode) => void;
  /** 受控锚点日期；省略时组件内部非受控管理 */
  date?: Date | string;
  /** 非受控默认锚点日期，默认今天 */
  defaultDate?: Date | string;
  /** 锚点日期变化回调 */
  onDateChange?: (date: Date) => void;
  /** 可见时间范围或视图变化时触发，便于按区间调用 sdk.data.findMany 懒加载 */
  onRangeChange?: (range: CalendarRange) => void;
  /** 点击具体事件回调（推荐衔接 sdk.nav.openRecord） */
  onEventClick?: (event: T) => void;
  /** 点击空白日期格/日期区域回调 */
  onDateClick?: (date: Date, dateKey: string) => void;
  /** 自定义事件渲染槽位 */
  renderEvent?: (event: T, context: CalendarEventRenderContext) => ReactNode;
  /** 月视图单日最多展示条数，超出显示 +N 更多，默认 3 */
  maxVisiblePerDay?: number;
  /** 每周起始日：1 为周一（默认），0 为周日 */
  weekStartsOn?: CalendarWeekStart;
  /** 工具栏右侧自定义扩展区（如筛选器、新建按钮） */
  toolbarExtra?: ReactNode;
  /** 加载状态遮罩 */
  loading?: boolean;
  /** 日视图空态文案，默认 '当天暂无日程安排' */
  emptyDayText?: string;
  /** 外层容器扩展 className */
  className?: string;
}
