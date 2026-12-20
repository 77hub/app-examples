import type { ReactNode } from 'react';

export type MultiLevelAlign = 'left' | 'center' | 'right';
export type MultiLevelFixed = 'left';

export interface MultiLevelNumberFormatOptions {
  /** 小数位数，默认 2 */
  decimals?: number;
  /** 前缀，如 '¥' */
  prefix?: string;
  /** 后缀，如 '%' */
  suffix?: string;
  /** 是否按百分比放大（原值乘以 100 后展示），默认 false */
  isPercent?: boolean;
  /** 空值占位文案，默认 '-' */
  emptyText?: string;
  /** 负数是否使用红色警示样式，默认 false */
  negativeRed?: boolean;
}

export interface MultiLevelColumn<T> {
  /** 列唯一标识；叶子列未提供 render 时默认作为字段名从 row[key] 取值 */
  key: string;
  /** 表头标题 */
  title: ReactNode;
  /** 叶子列宽（px），默认 120；分组父列宽度由其所有叶子列宽度之和自动推导 */
  width?: number;
  /** 单元格对齐方式；未传时分组列默认 'center'，数值列默认 'right'，普通列默认 'left' */
  align?: MultiLevelAlign;
  /** 左侧冻结列（建议配置在左侧顶层列或顶层分组列上，子列自动继承） */
  fixed?: MultiLevelFixed;
  /** 快捷数值/金额列标记：开启千分位格式化（保留 2 位小数）、右对齐与等宽数字 */
  numeric?: boolean;
  /** 精细数值/金额格式化配置；传入后自动启用数值格式化与默认右对齐 */
  numberFormat?: MultiLevelNumberFormatOptions;
  /** 单元格文本是否单行省略，默认 true */
  ellipsis?: boolean;
  /** 表头单元格额外类名 */
  headerClassName?: string;
  /** 数据单元格额外类名 */
  cellClassName?: string | ((row: T, index: number) => string | undefined);
  /** 叶子列自定义渲染 */
  render?: (row: T, index: number) => ReactNode;
  /** 子列定义（非空时当前列作为多级表头分组节点） */
  children?: ReadonlyArray<MultiLevelColumn<T>>;
}

export interface HeaderCellMeta<T> {
  key: string;
  title: ReactNode;
  column: MultiLevelColumn<T>;
  colSpan: number;
  rowSpan: number;
  /** 所在表头行索引（0-based） */
  depth: number;
  /** 起始叶子列索引（0-based） */
  colStart: number;
  /** 单元格跨列总宽度（px） */
  width: number;
  isLeaf: boolean;
  fixed?: MultiLevelFixed;
  leftOffset?: number;
  isLastLeftFixed: boolean;
  align: MultiLevelAlign;
}

export interface LeafColumnMeta<T> {
  column: MultiLevelColumn<T>;
  index: number;
  width: number;
  fixed?: MultiLevelFixed;
  leftOffset?: number;
  isLastLeftFixed: boolean;
  align: MultiLevelAlign;
}

export interface HeaderLayoutResult<T> {
  /** 按层级排列的多行表头矩阵 */
  rows: HeaderCellMeta<T>[][];
  /** 从左到右展开的叶子列元数据 */
  leafColumns: LeafColumnMeta<T>[];
  /** 表头总行数（最大嵌套深度） */
  maxDepth: number;
  /** 表格内容总宽度（px） */
  totalWidth: number;
  /** 左侧冻结区总宽度（px） */
  leftFixedWidth: number;
}

export interface MultiLevelTableProps<T> {
  /** 嵌套多级列定义树 */
  columns: ReadonlyArray<MultiLevelColumn<T>>;
  /** 行数据列表 */
  data: ReadonlyArray<T>;
  /** 行唯一键：字段名或提取函数 */
  rowKey?: keyof T | ((row: T, index: number) => string);
  /** 表格滚动区域高度，默认 520（px） */
  height?: number | string;
  /** 数据行高（px），默认 38 */
  rowHeight?: number;
  /** 单层表头行高（px），默认 36 */
  headerRowHeight?: number;
  /** 启用 @tanstack/react-virtual 虚拟滚动的行数阈值，默认 100（大于该值自动启用） */
  virtualThreshold?: number;
  /** 虚拟滚动上下预渲染行数，默认 10 */
  overscan?: number;
  /** 底部吸底合计行，按叶子列 key 映射单元格内容 */
  summaryRow?: Partial<Record<string, ReactNode>>;
  /** 是否显示网格边框，默认 true */
  bordered?: boolean;
  /** 是否显示斑马纹，默认 true */
  striped?: boolean;
  /** 加载中状态 */
  loading?: boolean;
  /** 空态提示文案，默认 '暂无数据' */
  emptyText?: string;
  /** 自定义空态内容 */
  emptyRender?: ReactNode;
  /** 行点击回调 */
  onRowClick?: (row: T, index: number) => void;
  /** 动态行类名（可用于高亮小计/大类汇总行） */
  rowClassName?: (row: T, index: number) => string | undefined;
  /** 外层容器自定义 className */
  className?: string;
}
