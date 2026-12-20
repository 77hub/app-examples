import { matchText, splitMatchSegments } from '../../primitives';
import type {
  FlatTreeNode,
  FlattenedTreeNode,
  TreeBuildResult,
  TreeCheckVisualState,
  TreeNode,
  TreeSearchResult,
} from './types';

function normalizeParentId(parentId: string | null | undefined): string | null {
  if (parentId === null || parentId === undefined || parentId === '') {
    return null;
  }
  return parentId;
}

/**
 * 纯函数：将平铺节点数组（{ id, parentId, hasChildren?, ... }）构建为无环树森林，
 * 同时返回 O(1) 节点索引、父节点映射与可展开节点列表。
 */
export function buildTree<T extends FlatTreeNode>(
  nodes: ReadonlyArray<T>,
): TreeBuildResult<T> {
  const nodeMap = new Map<string, TreeNode<T>>();
  const orderedNodes: TreeNode<T>[] = [];

  for (const item of nodes) {
    if (nodeMap.has(item.id)) continue;
    const treeNode: TreeNode<T> = {
      id: item.id,
      parentId: normalizeParentId(item.parentId),
      data: item,
      children: [],
    };
    nodeMap.set(item.id, treeNode);
    orderedNodes.push(treeNode);
  }

  const roots: TreeNode<T>[] = [];
  const parentMap = new Map<string, string | null>();

  for (const node of orderedNodes) {
    const pid = node.parentId;
    if (pid !== null && pid !== node.id) {
      const parent = nodeMap.get(pid);
      if (parent !== undefined) {
        parent.children.push(node);
        parentMap.set(node.id, pid);
        continue;
      }
    }
    node.parentId = null;
    parentMap.set(node.id, null);
    roots.push(node);
  }

  // O(N) reachability pass: protect against disconnected cycles in dirty input data
  const visited = new Set<string>();
  const traverseMark = (startNodes: TreeNode<T>[]) => {
    const stack: TreeNode<T>[] = [];
    for (let i = startNodes.length - 1; i >= 0; i -= 1) {
      stack.push(startNodes[i]);
    }
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (visited.has(curr.id)) continue;
      visited.add(curr.id);
      if (curr.children.length > 0) {
        // Prune any back-edge to already-visited nodes
        let writeIdx = 0;
        for (let i = 0; i < curr.children.length; i += 1) {
          const child = curr.children[i];
          if (!visited.has(child.id)) {
            curr.children[writeIdx] = child;
            writeIdx += 1;
          }
        }
        curr.children.length = writeIdx;
        for (let i = curr.children.length - 1; i >= 0; i -= 1) {
          stack.push(curr.children[i]);
        }
      }
    }
  };

  traverseMark(roots);

  if (visited.size < orderedNodes.length) {
    for (const node of orderedNodes) {
      if (visited.has(node.id)) continue;
      const oldPid = node.parentId;
      if (oldPid !== null) {
        const oldParent = nodeMap.get(oldPid);
        if (oldParent !== undefined) {
          oldParent.children = oldParent.children.filter((c) => c.id !== node.id);
        }
      }
      node.parentId = null;
      parentMap.set(node.id, null);
      roots.push(node);
      traverseMark([node]);
    }
  }

  const expandableIds: string[] = [];
  for (const node of orderedNodes) {
    if (node.children.length > 0 || Boolean(node.data.hasChildren)) {
      expandableIds.push(node.id);
    }
  }

  return {
    roots,
    nodeMap,
    parentMap,
    expandableIds,
  };
}

/**
 * 纯函数：按 expandedIds 将树拍平为当前可见的有序节点列表（附带 depth / hasChildren / isExpanded / isLeaf）。
 * 采用显式栈迭代前序遍历，支持万级节点及任意深度而无递归栈溢出风险。
 */
export function flattenVisibleTree<T extends FlatTreeNode>(
  roots: ReadonlyArray<TreeNode<T>>,
  expandedIds: ReadonlySet<string> | ReadonlyArray<string>,
  visibleIds?: ReadonlySet<string> | null,
): FlattenedTreeNode<T>[] {
  const expandedSet =
    expandedIds instanceof Set
      ? expandedIds
      : new Set<string>(expandedIds as ReadonlyArray<string>);
  const result: FlattenedTreeNode<T>[] = [];
  const stack: Array<{ node: TreeNode<T>; depth: number }> = [];

  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push({ node: roots[i], depth: 0 });
  }

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (visibleIds != null && !visibleIds.has(node.id)) {
      continue;
    }

    const hasChildren = node.children.length > 0 || Boolean(node.data.hasChildren);
    const isExpanded = hasChildren && expandedSet.has(node.id);

    result.push({
      id: node.id,
      parentId: node.parentId,
      data: node.data,
      node,
      depth,
      hasChildren,
      isExpanded,
      isLeaf: !hasChildren,
    });

    if (isExpanded && node.children.length > 0) {
      for (let i = node.children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: node.children[i], depth: depth + 1 });
      }
    }
  }

  return result;
}

/**
 * 纯函数：按关键词过滤树节点（支持中英文子串及拼音全拼/首字母匹配），
 * 自动计算命中节点集合、可见节点集合与需自动展开的祖先路径集合。
 * 命中节点的已加载后代同样保留在 visibleIds 中（不强制展开），方便用户查看命中分支下的明细。
 */
export function filterTreeByQuery<T extends FlatTreeNode>(
  tree: TreeBuildResult<T>,
  query: string,
  getSearchText: (node: T) => string,
): TreeSearchResult | null {
  const trimmed = query.trim();
  if (trimmed === '') {
    return null;
  }

  const matchedIds = new Set<string>();
  const visibleIds = new Set<string>();
  const autoExpandedIds = new Set<string>();

  for (const [id, treeNode] of tree.nodeMap) {
    const text = getSearchText(treeNode.data);
    if (!matchText(text, trimmed).matched) continue;

    matchedIds.add(id);
    visibleIds.add(id);

    // Mark all ancestors as visible and auto-expanded
    let ancestorId = tree.parentMap.get(id) ?? null;
    while (ancestorId !== null) {
      visibleIds.add(ancestorId);
      autoExpandedIds.add(ancestorId);
      ancestorId = tree.parentMap.get(ancestorId) ?? null;
    }

    // Keep descendants of matched node accessible when the user expands it
    if (treeNode.children.length > 0) {
      const stack = [...treeNode.children];
      while (stack.length > 0) {
        const desc = stack.pop()!;
        if (!visibleIds.has(desc.id)) {
          visibleIds.add(desc.id);
          for (const child of desc.children) {
            stack.push(child);
          }
        }
      }
    }
  }

  return {
    matchedIds,
    visibleIds,
    autoExpandedIds,
  };
}

/**
 * 纯函数：O(N) 后序推导每个节点的复选框展示态（checked / indeterminate / unchecked）。
 */
export function computeCheckVisualMap<T extends FlatTreeNode>(
  roots: ReadonlyArray<TreeNode<T>>,
  checkedSet: ReadonlySet<string>,
  checkStrictly: boolean = false,
): Map<string, TreeCheckVisualState> {
  const visualMap = new Map<string, TreeCheckVisualState>();

  // Iterative pre-order collection
  const order: TreeNode<T>[] = [];
  const stack: TreeNode<T>[] = [];
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push(roots[i]);
  }
  while (stack.length > 0) {
    const curr = stack.pop()!;
    order.push(curr);
    for (let i = curr.children.length - 1; i >= 0; i -= 1) {
      stack.push(curr.children[i]);
    }
  }

  if (checkStrictly) {
    for (const node of order) {
      visualMap.set(node.id, checkedSet.has(node.id) ? 'checked' : 'unchecked');
    }
    return visualMap;
  }

  // Reverse pre-order guarantees every child is evaluated before its parent
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const node = order[i];
    if (node.children.length === 0) {
      visualMap.set(node.id, checkedSet.has(node.id) ? 'checked' : 'unchecked');
      continue;
    }

    const enabledChildren = node.children.filter((c) => !c.data.disabled);
    const candidates = enabledChildren.length > 0 ? enabledChildren : node.children;

    let checkedCount = 0;
    let indeterminateCount = 0;
    for (const child of candidates) {
      const childState = visualMap.get(child.id) ?? 'unchecked';
      if (childState === 'checked') {
        checkedCount += 1;
      } else if (childState === 'indeterminate') {
        indeterminateCount += 1;
      }
    }

    if (checkedCount === candidates.length) {
      visualMap.set(node.id, 'checked');
    } else if (checkedCount > 0 || indeterminateCount > 0) {
      visualMap.set(node.id, 'indeterminate');
    } else {
      visualMap.set(node.id, 'unchecked');
    }
  }

  return visualMap;
}

/**
 * 纯函数：切换单个节点的勾选态，默认执行父子联动勾选（跳过 disabled 节点）。
 */
export function toggleTreeNodeCheck<T extends FlatTreeNode>(
  targetId: string,
  shouldCheck: boolean,
  tree: TreeBuildResult<T>,
  checkedSet: ReadonlySet<string>,
  checkStrictly: boolean = false,
): string[] {
  const targetNode = tree.nodeMap.get(targetId);
  if (targetNode === undefined || targetNode.data.disabled) {
    return Array.from(checkedSet);
  }

  const nextSet = new Set(checkedSet);

  if (checkStrictly) {
    if (shouldCheck) {
      nextSet.add(targetId);
    } else {
      nextSet.delete(targetId);
    }
    return Array.from(nextSet);
  }

  // Cascade down to target + all non-disabled loaded descendants
  const stack: TreeNode<T>[] = [targetNode];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr.data.disabled) continue;
    if (shouldCheck) {
      nextSet.add(curr.id);
    } else {
      nextSet.delete(curr.id);
    }
    for (const child of curr.children) {
      stack.push(child);
    }
  }

  // Propagate up to ancestors
  let ancestorId = tree.parentMap.get(targetId) ?? null;
  while (ancestorId !== null) {
    const ancestor = tree.nodeMap.get(ancestorId);
    if (ancestor !== undefined && !ancestor.data.disabled) {
      const enabledChildren = ancestor.children.filter((c) => !c.data.disabled);
      const candidates = enabledChildren.length > 0 ? enabledChildren : ancestor.children;
      const allChecked =
        candidates.length > 0 && candidates.every((child) => nextSet.has(child.id));
      if (allChecked) {
        nextSet.add(ancestor.id);
      } else {
        nextSet.delete(ancestor.id);
      }
    }
    ancestorId = tree.parentMap.get(ancestorId) ?? null;
  }

  return Array.from(nextSet);
}

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

/**
 * 纯函数：按中英文子串与拼音全拼/首字母匹配拆分高亮片段，避免 dangerouslySetInnerHTML 风险。
 */
export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  return splitMatchSegments(text, query);
}
