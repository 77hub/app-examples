import type { ExtAppFilterNode } from '@77hub/app-sdk';

/** 平台结构化查询单页上限 */
export const ERP_QUERY_MAX_LIMIT = 200;

/** 将 limit 安全收敛到平台允许范围 `1..200` */
export function clampQueryLimit(limit?: number, fallback = ERP_QUERY_MAX_LIMIT): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return Math.max(1, Math.min(ERP_QUERY_MAX_LIMIT, Math.trunc(fallback)));
  }
  return Math.max(1, Math.min(ERP_QUERY_MAX_LIMIT, Math.trunc(limit)));
}

/** 合并多个可选过滤条件（自动剔除空节点、避免多余嵌套） */
export function mergeFilters(
  ...nodes: readonly (ExtAppFilterNode | undefined | null)[]
): ExtAppFilterNode | undefined {
  const valid: ExtAppFilterNode[] = [];
  for (const node of nodes) {
    if (node) valid.push(node);
  }
  if (valid.length === 0) return undefined;
  if (valid.length === 1) return valid[0];
  return { logic: 'and', children: valid };
}

/**
 * 构造树形实体子树过滤条件：`idPath like "%<parentId>,%"`。
 *
 * 适用于 `Subject`、`ProductCategory`、`Department` 等带逗号分隔 `idPath` 的树形实体。
 */
export function buildSubtreeFilter(
  parentId: string,
  idPathField = 'idPath',
): ExtAppFilterNode | undefined {
  const safeId = parentId.trim();
  if (!safeId) return undefined;
  return { field: idPathField, op: 'like', value: `%${safeId},%` };
}

/** 构造多字段关键词模糊搜索条件（自动补 `%...%`，与平台 `like` 语义对齐） */
export function buildKeywordFilter(
  keyword: string | undefined,
  fields: readonly string[],
): ExtAppFilterNode | undefined {
  const kw = (keyword ?? '').trim();
  if (!kw || fields.length === 0) return undefined;
  const pattern = kw.includes('%') ? kw : `%${kw}%`;
  if (fields.length === 1) {
    return { field: fields[0], op: 'like', value: pattern };
  }
  return {
    logic: 'or',
    children: fields.map((field) => ({ field, op: 'like' as const, value: pattern })),
  };
}

/**
 * 表单下拉防脱节助手：保证受控值一定落在实际可选列表内。
 *
 * 当原生 `<select value={selectedId}>` 绑定的值不在 `options` 中时，浏览器会静默渲染第 1 项，
 * 导致界面展示与 React state 脱节。优先保留合法的 `preferredId`，否则回退到首项或空字符串。
 */
export function resolveSelectedOptionId<T extends { readonly id: string }>(
  options: readonly T[],
  preferredId?: string | null,
): string {
  const target = (preferredId ?? '').trim();
  if (target && options.some((item) => item.id === target)) {
    return target;
  }
  return options[0]?.id ?? '';
}
