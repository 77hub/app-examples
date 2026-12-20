import type {
  HeaderCellMeta,
  HeaderLayoutResult,
  LeafColumnMeta,
  MultiLevelAlign,
  MultiLevelColumn,
  MultiLevelFixed,
  MultiLevelNumberFormatOptions,
} from './types';

const DEFAULT_COL_WIDTH = 120;

function hasChildren<T>(col: MultiLevelColumn<T>): boolean {
  return Array.isArray(col.children) && col.children.length > 0;
}

function computeMaxDepth<T>(columns: ReadonlyArray<MultiLevelColumn<T>>): number {
  let max = 0;
  for (const col of columns) {
    const depth = hasChildren(col) ? 1 + computeMaxDepth(col.children!) : 1;
    if (depth > max) {
      max = depth;
    }
  }
  return max;
}

function resolveLeafAlign<T>(col: MultiLevelColumn<T>): MultiLevelAlign {
  if (col.align !== undefined) return col.align;
  if (col.numeric || col.numberFormat !== undefined) return 'right';
  return 'left';
}

function resolveGroupAlign<T>(col: MultiLevelColumn<T>): MultiLevelAlign {
  return col.align ?? 'center';
}

/**
 * 纯函数：将嵌套多级列定义树展开为多行表头矩阵（自动推导 colSpan / rowSpan / 左侧冻结偏移）
 * 与有序叶子列列表。
 */
export function buildHeaderRows<T>(
  columns: ReadonlyArray<MultiLevelColumn<T>>,
  defaultColWidth: number = DEFAULT_COL_WIDTH,
): HeaderLayoutResult<T> {
  if (columns.length === 0) {
    return {
      rows: [],
      leafColumns: [],
      maxDepth: 0,
      totalWidth: 0,
      leftFixedWidth: 0,
    };
  }

  // Stable partition: ensure top-level fixed='left' branches sit contiguously on the left
  const leftFixedTopCols: MultiLevelColumn<T>[] = [];
  const normalTopCols: MultiLevelColumn<T>[] = [];
  for (const col of columns) {
    if (col.fixed === 'left') {
      leftFixedTopCols.push(col);
    } else {
      normalTopCols.push(col);
    }
  }
  const orderedTopCols = [...leftFixedTopCols, ...normalTopCols];

  const maxDepth = computeMaxDepth(orderedTopCols);
  const rows: HeaderCellMeta<T>[][] = Array.from({ length: maxDepth }, () => []);
  const leafColumns: LeafColumnMeta<T>[] = [];

  const visit = (
    col: MultiLevelColumn<T>,
    depth: number,
    inheritedFixed?: MultiLevelFixed,
  ): { colSpan: number; width: number } => {
    const fixed = inheritedFixed ?? col.fixed;
    const colStart = leafColumns.length;

    if (!hasChildren(col)) {
      const width = Math.max(40, col.width ?? defaultColWidth);
      const align = resolveLeafAlign(col);
      const rowSpan = Math.max(1, maxDepth - depth);

      leafColumns.push({
        column: col,
        index: colStart,
        width,
        fixed,
        leftOffset: undefined,
        isLastLeftFixed: false,
        align,
      });

      rows[depth].push({
        key: col.key,
        title: col.title,
        column: col,
        colSpan: 1,
        rowSpan,
        depth,
        colStart,
        width,
        isLeaf: true,
        fixed,
        leftOffset: undefined,
        isLastLeftFixed: false,
        align,
      });

      return { colSpan: 1, width };
    }

    // Reserve slot in pre-order so cells at each depth stay strictly left-to-right
    const cell: HeaderCellMeta<T> = {
      key: col.key,
      title: col.title,
      column: col,
      colSpan: 0,
      rowSpan: 1,
      depth,
      colStart,
      width: 0,
      isLeaf: false,
      fixed,
      leftOffset: undefined,
      isLastLeftFixed: false,
      align: resolveGroupAlign(col),
    };
    rows[depth].push(cell);

    let totalColSpan = 0;
    let totalWidth = 0;
    for (const child of col.children!) {
      const childMetrics = visit(child, depth + 1, fixed);
      totalColSpan += childMetrics.colSpan;
      totalWidth += childMetrics.width;
    }

    cell.colSpan = totalColSpan;
    cell.width = totalWidth;
    return { colSpan: totalColSpan, width: totalWidth };
  };

  for (const topCol of orderedTopCols) {
    visit(topCol, 0, undefined);
  }

  // Compute cumulative horizontal x-coordinates for all leaf columns
  const leafStartX = new Array<number>(leafColumns.length);
  let cursorX = 0;
  for (let i = 0; i < leafColumns.length; i += 1) {
    leafStartX[i] = cursorX;
    cursorX += leafColumns[i].width;
  }
  const totalWidth = cursorX;

  // Count contiguous leading left-fixed leaves (only leading contiguous leaves can safely stick)
  let leftFixedLeafCount = 0;
  while (
    leftFixedLeafCount < leafColumns.length &&
    leafColumns[leftFixedLeafCount].fixed === 'left'
  ) {
    leftFixedLeafCount += 1;
  }

  let leftFixedWidth = 0;
  for (let i = 0; i < leafColumns.length; i += 1) {
    const leaf = leafColumns[i];
    if (i < leftFixedLeafCount) {
      leaf.fixed = 'left';
      leaf.leftOffset = leafStartX[i];
      leaf.isLastLeftFixed = i === leftFixedLeafCount - 1;
      leftFixedWidth += leaf.width;
    } else {
      // Non-leading fixed flags cannot stick without overlapping scrolling columns
      leaf.fixed = undefined;
      leaf.leftOffset = undefined;
      leaf.isLastLeftFixed = false;
    }
  }

  for (const row of rows) {
    for (const cell of row) {
      const cellEnd = cell.colStart + cell.colSpan;
      if (cell.fixed === 'left' && cellEnd <= leftFixedLeafCount) {
        cell.leftOffset = leafStartX[cell.colStart];
        cell.isLastLeftFixed = leftFixedLeafCount > 0 && cellEnd === leftFixedLeafCount;
      } else {
        cell.fixed = undefined;
        cell.leftOffset = undefined;
        cell.isLastLeftFixed = false;
      }
    }
  }

  return {
    rows,
    leafColumns,
    maxDepth,
    totalWidth,
    leftFixedWidth,
  };
}

const numberFormatterCache = new Map<number, Intl.NumberFormat>();

function getNumberFormatter(decimals: number): Intl.NumberFormat {
  const clamped = Math.max(0, Math.min(8, Math.trunc(decimals)));
  let formatter = numberFormatterCache.get(clamped);
  if (!formatter) {
    formatter = new Intl.NumberFormat('zh-CN', {
      minimumFractionDigits: clamped,
      maximumFractionDigits: clamped,
    });
    numberFormatterCache.set(clamped, formatter);
  }
  return formatter;
}

export interface FormattedNumberResult {
  text: string;
  isNegative: boolean;
  isEmpty: boolean;
}

/**
 * 纯函数：格式化金额/数字单元格值（千分位、小数位、前后缀、百分比放大与负数判定）。
 */
export function formatMultiLevelNumber(
  value: unknown,
  options?: MultiLevelNumberFormatOptions,
): FormattedNumberResult {
  const emptyText = options?.emptyText ?? '-';
  if (value === null || value === undefined || value === '') {
    return { text: emptyText, isNegative: false, isEmpty: true };
  }

  const rawNum = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(rawNum)) {
    return { text: String(value), isNegative: false, isEmpty: false };
  }

  const scaled = options?.isPercent ? rawNum * 100 : rawNum;
  const decimals = options?.decimals ?? 2;
  const formatted = getNumberFormatter(decimals).format(scaled);
  const prefix = options?.prefix ?? '';
  const suffix = options?.suffix ?? (options?.isPercent ? '%' : '');

  return {
    text: `${prefix}${formatted}${suffix}`,
    isNegative: scaled < 0,
    isEmpty: false,
  };
}
