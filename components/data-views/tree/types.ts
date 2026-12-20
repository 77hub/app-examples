import type { ReactNode } from 'react';

/** 平铺树节点最小数据契约（纯数据驱动，零业务实体耦合） */
export interface FlatTreeNode {
  /** 节点全局唯一 ID */
  id: string;
  /** 父节点 ID；为空/null/undefined 或父节点不存在时作为根节点 */
  parentId?: string | null;
  /** 默认展示文案（未传入 getLabel 时使用） */
  label?: string;
  /** 显式声明存在子节点（用于懒加载场景下尚未拉取子节点时展示展开图标） */
  hasChildren?: boolean;
  /** 是否禁用交互与勾选 */
  disabled?: boolean;
}

/** 内部建树后的嵌套树节点结构 */
export interface TreeNode<T extends FlatTreeNode = FlatTreeNode> {
  id: string;
  parentId: string | null;
  data: T;
  children: TreeNode<T>[];
}

/** buildTree 纯函数返回结果 */
export interface TreeBuildResult<T extends FlatTreeNode = FlatTreeNode> {
  /** 根节点列表 */
  roots: TreeNode<T>[];
  /** 按节点 ID 索引的 O(1) 查找表 */
  nodeMap: Map<string, TreeNode<T>>;
  /** 子节点 ID -> 父节点 ID（根节点映射为 null） */
  parentMap: Map<string, string | null>;
  /** 所有包含子节点（或 hasChildren=true）的节点 ID 列表 */
  expandableIds: string[];
}

/** 按展开状态拍平后的可见行节点 */
export interface FlattenedTreeNode<T extends FlatTreeNode = FlatTreeNode> {
  id: string;
  parentId: string | null;
  data: T;
  node: TreeNode<T>;
  /** 节点层级深度（根节点为 0） */
  depth: number;
  /** 是否存在已加载子节点或声明了 hasChildren=true */
  hasChildren: boolean;
  /** 当前是否处于展开态 */
  isExpanded: boolean;
  /** 是否为叶子节点（!hasChildren） */
  isLeaf: boolean;
}

export type TreeCheckVisualState = 'checked' | 'indeterminate' | 'unchecked';
export type TreeSelectionMode = 'single' | 'multiple' | 'none';

export interface TreeSearchResult {
  matchedIds: Set<string>;
  visibleIds: Set<string>;
  autoExpandedIds: Set<string>;
}

export interface TreeNodeRenderMeta {
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  isSelected: boolean;
  isMatched: boolean;
  query: string;
}

export interface TreeProps<T extends FlatTreeNode> {
  /** 平铺节点数组 */
  nodes: ReadonlyArray<T>;
  /** 提取节点展示文本，默认读取 node.label ?? node.id */
  getLabel?: (node: T) => string;
  /** 提取搜索匹配文本，默认复用 getLabel */
  getSearchText?: (node: T) => string;
  /** 自定义节点主文案渲染（传入后将覆盖默认高亮文本） */
  renderLabel?: (node: T, meta: TreeNodeRenderMeta) => ReactNode;
  /** 自定义节点图标；若未传且 showIcon=true 则使用默认文件夹/文档图标 */
  renderIcon?: (node: T, meta: Omit<TreeNodeRenderMeta, 'isSelected' | 'isMatched' | 'query'>) => ReactNode;
  /** 节点右侧扩展插槽（如人数角标、科目编码等） */
  renderExtra?: (node: T, meta: TreeNodeRenderMeta) => ReactNode;
  /** 是否展示默认文件夹/文件图标，默认 true */
  showIcon?: boolean;
  /** 树滚动视口高度，默认 480（px） */
  height?: number | string;
  /** 单个节点行高（px），默认 34 */
  itemHeight?: number;
  /** 每层缩进像素，默认 20 */
  indent?: number;
  /** 虚拟滚动上下预渲染节点数，默认 12 */
  overscan?: number;
  /** 受控展开节点 ID 列表 */
  expandedIds?: ReadonlyArray<string>;
  /** 非受控默认展开节点 ID 列表 */
  defaultExpandedIds?: ReadonlyArray<string>;
  /** 非受控默认展开所有已有子节点的分支，默认 false */
  defaultExpandAll?: boolean;
  /** 展开节点集合变更回调 */
  onExpandedIdsChange?: (expandedIds: string[]) => void;
  /** 选择模式：单选 / 多选（含父子联动勾选与半选）/ 禁用，默认 'single' */
  selectionMode?: TreeSelectionMode;
  /** 单选受控选中节点 ID */
  selectedId?: string | null;
  /** 单选非受控默认选中节点 ID */
  defaultSelectedId?: string | null;
  /** 单选/点击节点选中回调 */
  onSelect?: (id: string | null, node: T | null) => void;
  /** 多选受控已勾选节点 ID 列表 */
  checkedIds?: ReadonlyArray<string>;
  /** 多选非受控默认已勾选节点 ID 列表 */
  defaultCheckedIds?: ReadonlyArray<string>;
  /** 多选是否关闭父子联动（true 为严格独立勾选），默认 false */
  checkStrictly?: boolean;
  /** 多选勾选变化回调 */
  onCheckedIdsChange?: (checkedIds: string[], checkedNodes: T[]) => void;
  /** 是否显示顶部搜索框，默认 true */
  searchable?: boolean;
  /** 搜索输入框占位提示，默认 '搜索节点...' */
  searchPlaceholder?: string;
  /** 受控搜索关键词 */
  searchQuery?: string;
  /** 搜索关键词变化回调 */
  onSearchQueryChange?: (query: string) => void;
  /** 懒加载子节点回调（当节点 hasChildren=true 且尚未加载子节点时展开触发） */
  onLoadChildren?: (node: T) => Promise<void> | void;
  /** 空态提示文案，默认 '暂无数据' */
  emptyText?: string;
  /** 搜索无结果提示文案，默认 '未找到匹配节点' */
  emptySearchText?: string;
  /** 外层容器自定义 className */
  className?: string;
}

export type TreeTableAlign = 'left' | 'center' | 'right';
export type TreeTableFixed = 'left';

export interface TreeTableRowMeta {
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  index: number;
  /** 搜索过滤生效时标识当前节点是否直接命中 */
  isMatched?: boolean;
  /** 当前生效的搜索关键词（已去首尾空白） */
  query?: string;
}

export interface TreeTableColumn<T extends FlatTreeNode> {
  /** 列唯一标识；未提供 render 时默认读取 node[key] */
  key: string;
  /** 表头标题 */
  title: ReactNode;
  /** 列宽（px），首列默认 260，其余列默认 140 */
  width?: number;
  /** 对齐方式；numeric=true 时默认 'right'，其余默认 'left' */
  align?: TreeTableAlign;
  /** 左侧固定列（常用于首列树形维度列） */
  fixed?: TreeTableFixed;
  /** 数值列标记：右对齐、千分位格式化与等宽数字 tabular-nums */
  numeric?: boolean;
  /** numeric=true 时保留小数位数，默认 2 */
  decimals?: number;
  /** 单元格文本单行省略，默认 true */
  ellipsis?: boolean;
  /** 自定义单元格渲染 */
  render?: (node: T, meta: TreeTableRowMeta) => ReactNode;
}

export interface TreeTableProps<T extends FlatTreeNode> {
  /** 平铺树节点数组 */
  nodes: ReadonlyArray<T>;
  /** 列定义列表（首列自动承载层级缩进与展开折叠图标） */
  columns: ReadonlyArray<TreeTableColumn<T>>;
  /** 表格滚动区域高度，默认 520（px） */
  height?: number | string;
  /** 行高（px），默认 40 */
  rowHeight?: number;
  /** 表头高度（px），默认 40 */
  headerHeight?: number;
  /** 首列每层缩进像素，默认 20 */
  indent?: number;
  /** 虚拟滚动上下预渲染行数，默认 12 */
  overscan?: number;
  /** 受控展开节点 ID 列表 */
  expandedIds?: ReadonlyArray<string>;
  /** 非受控默认展开节点 ID 列表 */
  defaultExpandedIds?: ReadonlyArray<string>;
  /** 非受控默认展开所有已有子节点的分支，默认 false */
  defaultExpandAll?: boolean;
  /** 展开节点集合变更回调 */
  onExpandedIdsChange?: (expandedIds: string[]) => void;
  /** 懒加载子节点回调 */
  onLoadChildren?: (node: T) => Promise<void> | void;
  /** 底部吸底汇总行，按列 key 映射单元格内容 */
  summaryRow?: Partial<Record<string, ReactNode>>;
  /** 当前高亮选中的节点 ID */
  selectedId?: string | null;
  /** 行点击回调 */
  onRowClick?: (node: T, meta: TreeTableRowMeta) => void;
  /** 动态行类名 */
  rowClassName?: (node: T, meta: TreeTableRowMeta) => string | undefined;
  /** 加载中遮罩 */
  loading?: boolean;
  /** 空态提示文案，默认 '暂无数据' */
  emptyText?: string;
  /** 自定义空态内容 */
  emptyRender?: ReactNode;
  /** 是否显示底部状态条（可见/总节点数、展开/收起快捷操作），默认 true */
  showStatusBar?: boolean;
  /** 底部状态条右侧扩展插槽 */
  statusBarExtra?: ReactNode;
  /** 是否显示顶部搜索框（支持中英文子串及拼音全拼/首字母匹配），默认 false */
  searchable?: boolean;
  /** 搜索输入框占位提示，默认 '搜索节点（支持拼音/首字母）...' */
  searchPlaceholder?: string;
  /** 受控搜索关键词（即使 searchable=false 也可由外部输入框驱动过滤与高亮） */
  searchQuery?: string;
  /** 搜索关键词变化回调 */
  onSearchQueryChange?: (query: string) => void;
  /** 提取搜索匹配文本，默认读取首列字段或 node.label ?? node.id */
  getSearchText?: (node: T) => string;
  /** 搜索无结果提示文案，默认 '未找到匹配节点' */
  emptySearchText?: string;
  /** 外层容器自定义 className */
  className?: string;
}
