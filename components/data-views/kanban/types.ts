import type { ReactNode } from 'react';

export type KanbanCardPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface KanbanCardTag {
  label: string;
  /** 语义色或自定义 CSS 颜色 */
  color?: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate' | (string & {});
}

export interface KanbanCard {
  /** 卡片唯一 ID */
  id: string;
  /** 所属列 ID（对应 KanbanColumn.id） */
  columnId: string;
  /** 卡片主标题 */
  title: string;
  /** 可选单据/任务编号（如 SO-2026-0018） */
  code?: string;
  /** 可选数值/金额（供列头 sumField 汇总或默认卡片展示） */
  amount?: number;
  /** 可选格式化后的金额/数值文本；未传时默认格式化 amount */
  amountText?: string;
  /** 可选标签列表 */
  tags?: ReadonlyArray<KanbanCardTag | string>;
  /** 可选负责人 */
  assignee?: string;
  /** 可选截止日期文本（如 2026-06-30） */
  dueDate?: string;
  /** 是否已逾期（默认卡片会红字高亮截止日期） */
  overdue?: boolean;
  /** 可选优先级指示 */
  priority?: KanbanCardPriority;
  /** 禁止拖拽此卡片 */
  disabled?: boolean;
}

export interface KanbanColumn {
  /** 列唯一 ID */
  id: string;
  /** 列标题 */
  title: string;
  /** 列头状态色点（CSS 颜色值，如 #2563eb） */
  color?: string;
  /** 列说明文本 */
  description?: string;
  /** 可选在制品上限（WIP Limit），超出时列头数量角标高亮提醒 */
  wipLimit?: number;
  /** 是否禁止向该列拖入卡片 */
  disabled?: boolean;
}

export interface KanbanColumnSummary<T extends KanbanCard = KanbanCard> {
  column: KanbanColumn;
  cards: ReadonlyArray<T>;
  count: number;
  total: number;
}

export interface KanbanCardRenderContext {
  column: KanbanColumn;
  /** 原卡片是否正在被拖拽（原位半透明占位） */
  isDragging: boolean;
  /** 是否正在 DragOverlay 浮层中渲染 */
  isOverlay: boolean;
  /** 该卡片的乐观移动请求是否仍在等待后端响应 */
  isPending: boolean;
}

export interface KanbanMoveErrorContext<T extends KanbanCard = KanbanCard> {
  cardId: string;
  fromCol: string;
  toCol: string;
  card: T;
}

export interface KanbanBoardProps<T extends KanbanCard = KanbanCard> {
  /** 分栏配置 */
  columns: ReadonlyArray<KanbanColumn>;
  /** 卡片列表（组件内置乐观更新与失败回滚，同时响应外部受控刷新） */
  cards: ReadonlyArray<T>;
  /**
   * 跨列拖拽松手回调；支持同步或返回 Promise。
   * 返回 rejected Promise 或抛出异常时，组件将自动回滚卡片到原列并展示错误提示。
   */
  onMoveCard?: (
    cardId: string,
    fromCol: string,
    toCol: string,
    card: T,
  ) => Promise<void> | void;
  /** 拖拽提交失败并回滚后的附加错误回调 */
  onMoveError?: (error: unknown, context: KanbanMoveErrorContext<T>) => void;
  /** 点击卡片回调（拖拽不会误触发） */
  onCardClick?: (card: T, column: KanbanColumn) => void;
  /** 自定义卡片渲染槽位；未提供时使用默认 ERP 业务卡片样式 */
  renderCard?: (card: T, context: KanbanCardRenderContext) => ReactNode;
  /** 列头数值汇总字段名或提取函数（例如 'amount'） */
  sumField?: keyof T | ((card: T) => number | null | undefined);
  /** 自定义列头汇总展示（优先级高于默认 sumField 格式化） */
  summaryFormatter?: (summary: KanbanColumnSummary<T>) => ReactNode;
  /** 自定义空列提示文案，默认 '暂无卡片，可拖拽至此' */
  emptyColumnText?: string;
  /** 自定义空列内容渲染 */
  renderEmptyColumn?: (column: KanbanColumn, isOver: boolean) => ReactNode;
  /** 单列宽度（px），默认 300 */
  columnWidth?: number;
  /** 看板最大高度或固定高度；设置后各列内部独立纵向滚动 */
  height?: number | string;
  /** 全局禁用拖拽 */
  disabled?: boolean;
  /** 加载状态遮罩 */
  loading?: boolean;
  /** 外层容器扩展 className */
  className?: string;
}
