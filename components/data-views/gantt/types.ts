import type { ReactNode } from 'react';

export type GanttZoomLevel = 'day' | 'week' | 'month' | 'quarter';

export type GanttTaskType = 'task' | 'summary' | 'milestone';

export interface GanttTaskDates {
  /** 计划开始日期（YYYY-MM-DD） */
  startDate: string;
  /** 计划结束日期（YYYY-MM-DD） */
  endDate: string;
}

export interface GanttTask {
  /** 任务唯一 ID */
  id: string;
  /** 父级任务 ID（用于构建 WBS 层级树，省略或 null 为根节点） */
  parentId?: string | null;
  /** 任务名称 */
  name: string;
  /** 可选 WBS 编码或单据编号 */
  code?: string;
  /** 计划开始日期（YYYY-MM-DD、ISO 字符串或 Date） */
  startDate: Date | string;
  /** 计划结束日期（YYYY-MM-DD、ISO 字符串或 Date；里程碑可与 startDate 相同） */
  endDate: Date | string;
  /** 实际开始日期（传入后启用计划条 vs 实际条双条对比） */
  actualStartDate?: Date | string | null;
  /** 实际结束日期（省略但传了 actualStartDate 时默认取 actualStartDate） */
  actualEndDate?: Date | string | null;
  /** 完成进度（0 - 100） */
  progress?: number;
  /** 节点类型：普通任务 / 阶段汇总 / 里程碑，默认 'task' */
  type?: GanttTaskType;
  /** 前置依赖任务 ID 列表（Finish-to-Start SVG 连线箭头） */
  dependencies?: ReadonlyArray<string>;
  /** 负责人 */
  assignee?: string;
  /** 可选自定义条形颜色（CSS 颜色值，如 '#2563eb'） */
  color?: string;
  /** 可选状态标签 */
  statusLabel?: string;
  /** 是否禁止拖拽调期（仅在 editable=true 时生效） */
  disabled?: boolean;
  /** 透传业务数据 */
  meta?: Record<string, unknown>;
}

export interface GanttDatesErrorContext<T extends GanttTask = GanttTask> {
  taskId: string;
  prevDates: GanttTaskDates;
  nextDates: GanttTaskDates;
  task: T;
}

export interface GanttChartProps<T extends GanttTask = GanttTask> {
  /** 扁平任务列表（通过 parentId 自动构建 WBS 树） */
  tasks: ReadonlyArray<T>;
  /** 受控时间缩放档位 */
  zoom?: GanttZoomLevel;
  /** 非受控初始缩放档位，默认 'week' */
  defaultZoom?: GanttZoomLevel;
  /** 缩放档位变化回调 */
  onZoomChange?: (zoom: GanttZoomLevel) => void;
  /** 显式指定时间轴起始日期（省略时根据所有任务自动计算并留白） */
  rangeStart?: Date | string;
  /** 显式指定时间轴结束日期（省略时根据所有任务自动计算并留白） */
  rangeEnd?: Date | string;
  /** 是否允许通过 Pointer Events 拖拽平移任务条或调整左右边缘工期，默认 false */
  editable?: boolean;
  /**
   * 拖拽调期松手回调；支持同步或返回 Promise。
   * 返回 rejected Promise 或抛出异常时，组件将自动回滚至原计划起止日期并弹出错误提示。
   */
  onTaskDatesChange?: (
    taskId: string,
    dates: GanttTaskDates,
    task: T,
  ) => Promise<void> | void;
  /** 调期失败回滚后的附加错误回调 */
  onTaskDatesError?: (error: unknown, context: GanttDatesErrorContext<T>) => void;
  /** 点击左侧 WBS 行或右侧任务条/里程碑回调（推荐衔接 sdk.nav.openRecord） */
  onTaskClick?: (task: T) => void;
  /** 自定义左侧 WBS 任务名称渲染 */
  renderTaskLabel?: (task: T, depth: number) => ReactNode;
  /** 是否展示前置依赖 SVG 连线，默认 true */
  showDependencies?: boolean;
  /** 是否展示今日竖向红线，默认 true */
  showTodayLine?: boolean;
  /** 默认展开的父节点 ID 集合；不传则默认全部展开 */
  defaultExpandedIds?: ReadonlyArray<string>;
  /** 左侧 WBS 树面板宽度（px），默认 290 */
  sidebarWidth?: number;
  /** 单行高度（px），默认 44 */
  rowHeight?: number;
  /** 甘特图视口高度（不含顶部工具栏），默认 500 */
  height?: number | string;
  /** 工具栏右侧扩展区 */
  toolbarExtra?: ReactNode;
  /** 加载中遮罩 */
  loading?: boolean;
  /** 空态文案，默认 '暂无排期任务' */
  emptyText?: string;
  /** 外层容器扩展 className */
  className?: string;
}
