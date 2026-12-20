import type { ReactNode } from 'react';

export type VirtualTableAlign = 'left' | 'center' | 'right';
export type VirtualTableFixed = 'left' | 'right';

export interface VirtualTableScrollToOptions {
  /** 滚动对齐位置，默认 'auto' */
  align?: 'start' | 'center' | 'end' | 'auto';
  /** 滚动行为，默认 'auto'（动态行高模式下建议保持 'auto'） */
  behavior?: 'auto' | 'smooth';
}

export interface VirtualTableHandle {
  /** 滚动到指定行索引（自动裁剪至合法范围） */
  scrollToIndex: (index: number, options?: VirtualTableScrollToOptions) => void;
  /** 滚动到指定纵向像素偏移 */
  scrollToOffset: (offset: number, options?: VirtualTableScrollToOptions) => void;
}

export interface VirtualTableColumn<T> {
  /** 列唯一标识；未提供 render 时默认作为字段名从 row[key] 取值 */
  key: string;
  /** 列标题 */
  title: ReactNode;
  /** 列宽（px），默认 140 */
  width?: number;
  /** 单元格对齐方式，默认 'left' */
  align?: VirtualTableAlign;
  /** 左/右固定列 */
  fixed?: VirtualTableFixed;
  /** 超长文本是否单行省略，默认 true */
  ellipsis?: boolean;
  /** 自定义单元格渲染 */
  render?: (row: T, index: number) => ReactNode;
}

export interface VirtualTableProps<T> {
  /** 列定义列表 */
  columns: ReadonlyArray<VirtualTableColumn<T>>;
  /** 行数据列表（支持 1,000 ~ 50,000+ 行） */
  data: ReadonlyArray<T>;
  /** 行唯一键：字段名或提取函数；开启 selectable 时强烈建议显式提供 */
  rowKey?: keyof T | ((row: T, index: number) => string);
  /** 表格滚动区域高度，默认 480（px） */
  height?: number | string;
  /** 单行固定高度（px），默认 40；未开启动态行高时作为精确行高 */
  rowHeight?: number;
  /**
   * 动态行高预估函数或预估值（px）。
   * 一旦传入将自动开启基于 @tanstack/react-virtual measureElement 的动态行高测量。
   */
  estimateRowHeight?: number | ((index: number, row: T) => number);
  /** 显式控制是否开启 measureElement 动态行高测量；传入 estimateRowHeight 时默认 true */
  dynamicRowHeight?: boolean;
  /** 表头高度（px），默认 40 */
  headerHeight?: number;
  /** 视口上下预渲染行数，默认 10 */
  overscan?: number;
  /** 加载中状态 */
  loading?: boolean;
  /** 空态提示文案，默认 '暂无数据' */
  emptyText?: string;
  /** 自定义空态内容 */
  emptyRender?: ReactNode;
  /** 底部固定合计行，按列 key 映射单元格内容 */
  summaryRow?: Partial<Record<string, ReactNode>>;
  /** 是否开启行勾选列 */
  selectable?: boolean;
  /** 受控已选行 key 列表；不传则在 selectable=true 时使用内部非受控状态 */
  selectedRowKeys?: ReadonlyArray<string>;
  /** 选中行变更回调 */
  onSelectionChange?: (selectedKeys: string[], selectedRows: T[]) => void;
  /** 行点击回调 */
  onRowClick?: (row: T, index: number) => void;
  /** 是否显示底部状态条（总行数 / 已选行数），默认 true */
  showStatusBar?: boolean;
  /** 底部状态条右侧扩展插槽 */
  statusBarExtra?: ReactNode;
  /** 外层容器自定义 className */
  className?: string;
}
