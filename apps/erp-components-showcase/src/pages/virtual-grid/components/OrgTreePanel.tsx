import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { Building2, ExternalLink, FolderTree, Users } from 'lucide-react';
import {
  ErrorBanner,
  HighlightText,
  formatMoney,
  roundDecimal,
} from '../../../../../../components/primitives';
import { openBillList } from '../../../../../../components/erp/nav-drilldown';
import {
  useDepartments,
  useOrgs,
  useUsers,
  type DepartmentOption,
  type OrgOption,
} from '../../../../../../components/erp/erp-queries';
import {
  Tree,
  TreeTable,
  buildTree,
  type FlatTreeNode,
  type TreeTableColumn,
} from '../../../../../../components/data-views/tree';
import type { GridEntity, RawGridBill } from './grid-helpers';

export interface OrgTreeNode extends FlatTreeNode {
  nodeKind: 'org' | 'department';
  code: string;
  name: string;
  orgId: string;
  childCount: number;
  directBillCount: number;
  directAmount: number;
  rollupBillCount: number;
  rollupAmount: number;
}

export interface OrgTreePanelProps {
  sdk: ExtAppSdk;
  entity: GridEntity;
  entityLabel: string;
  bills: ReadonlyArray<RawGridBill>;
  refreshToken: number;
}

function buildDirectoryTreeNodes(
  orgs: ReadonlyArray<OrgOption>,
  departments: ReadonlyArray<DepartmentOption>,
  bills: ReadonlyArray<RawGridBill>,
): { nodes: OrgTreeNode[]; defaultExpandedIds: string[] } {
  const billStats = new Map<string, { count: number; amount: number }>();
  for (const bill of bills) {
    const orgId = bill.createdOrgId;
    if (!orgId) continue;
    const amt = Number(bill.originAmount ?? 0);
    const safeAmt = Number.isFinite(amt) ? amt : 0;
    const prev = billStats.get(orgId) ?? { count: 0, amount: 0 };
    prev.count += 1;
    prev.amount = roundDecimal(prev.amount + safeAmt, 2);
    billStats.set(orgId, prev);
  }

  const orgIdSet = new Set(orgs.map((o) => o.id));
  const deptIdSet = new Set(departments.map((d) => d.id));
  const seenIds = new Set<string>();
  const baseNodes: OrgTreeNode[] = [];

  for (const org of orgs) {
    if (!org.id || seenIds.has(org.id)) continue;
    seenIds.add(org.id);
    const stat = billStats.get(org.id) ?? { count: 0, amount: 0 };
    const name = org.name.trim() || org.code.trim() || org.id;
    const code = org.code.trim() || '-';
    baseNodes.push({
      id: org.id,
      parentId: null,
      label: name,
      nodeKind: 'org',
      code,
      name,
      orgId: org.id,
      childCount: 0,
      directBillCount: stat.count,
      directAmount: stat.amount,
      rollupBillCount: stat.count,
      rollupAmount: stat.amount,
    });
  }

  for (const dept of departments) {
    if (!dept.id || seenIds.has(dept.id)) continue;
    seenIds.add(dept.id);
    const parentId =
      dept.parentId && deptIdSet.has(dept.parentId)
        ? dept.parentId
        : dept.legalEntityOrgId && orgIdSet.has(dept.legalEntityOrgId)
          ? dept.legalEntityOrgId
          : null;
    const name = dept.name.trim() || dept.code.trim() || dept.id;
    const code = dept.code.trim() || '-';
    baseNodes.push({
      id: dept.id,
      parentId,
      label: name,
      nodeKind: 'department',
      code,
      name,
      orgId: dept.legalEntityOrgId || parentId || '',
      childCount: 0,
      directBillCount: 0,
      directAmount: 0,
      rollupBillCount: 0,
      rollupAmount: 0,
    });
  }

  const built = buildTree(baseNodes);

  // Iterative post-order rollup of child counts and bill totals
  const order: Array<(typeof built.roots)[number]> = [];
  const stack = [...built.roots].reverse();
  while (stack.length > 0) {
    const curr = stack.pop()!;
    order.push(curr);
    for (let i = curr.children.length - 1; i >= 0; i -= 1) {
      stack.push(curr.children[i]);
    }
  }

  for (let i = order.length - 1; i >= 0; i -= 1) {
    const treeNode = order[i];
    treeNode.data.childCount = treeNode.children.length;
    let countSum = treeNode.data.directBillCount;
    let amountSum = treeNode.data.directAmount;
    for (const child of treeNode.children) {
      countSum += child.data.rollupBillCount;
      amountSum = roundDecimal(amountSum + child.data.rollupAmount, 2);
    }
    treeNode.data.rollupBillCount = countSum;
    treeNode.data.rollupAmount = amountSum;
  }

  const rankNode = (n: OrgTreeNode): number =>
    (n.nodeKind === 'org' ? 100000 : 0) +
    (n.rollupBillCount > 0 ? 10000 : 0) +
    n.childCount * 100 +
    n.rollupBillCount;

  const sortedIds: string[] = [];
  const collectSorted = (list: typeof built.roots) => {
    const sorted = [...list].sort((a, b) => rankNode(b.data) - rankNode(a.data));
    for (const item of sorted) {
      sortedIds.push(item.id);
      if (item.children.length > 0) {
        collectSorted(item.children);
      }
    }
  };
  collectSorted(built.roots);

  const orderedNodes = sortedIds
    .map((id) => built.nodeMap.get(id)?.data)
    .filter((item): item is OrgTreeNode => item !== undefined);

  const defaultExpandedIds = built.roots
    .filter((root) => root.children.length > 0)
    .sort((a, b) => rankNode(b.data) - rankNode(a.data))
    .slice(0, 4)
    .map((root) => root.id);

  return { nodes: orderedNodes, defaultExpandedIds };
}

export const OrgTreePanel: React.FC<OrgTreePanelProps> = ({
  sdk,
  entity,
  entityLabel,
  bills,
  refreshToken,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [didInitExpand, setDidInitExpand] = useState(false);

  // 通过 sdk.directory.* 并行加载当前用户授权范围内的业务单元与部门
  const orgsQuery = useOrgs({
    sdk,
    refreshKey: refreshToken,
  });
  const deptsQuery = useDepartments({
    sdk,
    allowAllAuthorizedOrgs: true,
    refreshKey: refreshToken,
  });

  const loading = orgsQuery.loading || deptsQuery.loading;
  const error = orgsQuery.error ?? deptsQuery.error;

  const { nodes, defaultExpandedIds } = useMemo(
    () => buildDirectoryTreeNodes(orgsQuery.items, deptsQuery.items, bills),
    [orgsQuery.items, deptsQuery.items, bills],
  );

  useEffect(() => {
    if (!didInitExpand && defaultExpandedIds.length > 0) {
      setExpandedIds(defaultExpandedIds);
      setDidInitExpand(true);
    }
  }, [defaultExpandedIds, didInitExpand]);

  const selectedNode = useMemo(
    () => nodes.find((item) => item.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  // 选中组织或部门后，按目录范围联动查询成员列表（兼容兼职与下级子部门）
  const membersQuery = useUsers({
    sdk,
    orgId: selectedNode?.nodeKind === 'org' ? selectedNode.id : undefined,
    departmentId: selectedNode?.nodeKind === 'department' ? selectedNode.id : undefined,
    includeSubDepartments: selectedNode?.nodeKind === 'department',
    includePartTime: true,
    bizUserOnly: true,
    limit: 50,
    enabled: Boolean(selectedNode),
  });

  const totalDirectBills = useMemo(
    () => nodes.reduce((sum, n) => sum + n.directBillCount, 0),
    [nodes],
  );

  const totalDirectAmount = useMemo(
    () => nodes.reduce((sum, n) => roundDecimal(sum + n.directAmount, 2), 0),
    [nodes],
  );

  const handleDrilldownOrg = useCallback(
    (targetOrgId: string, label: string) => {
      if (!targetOrgId) return;
      void openBillList(
        entity,
        { criterias: [{ field: 'createdOrgId', op: 'eq', value: targetOrgId }], autoload: true },
        sdk,
      ).catch((err) => {
        const msg = err instanceof Error ? err.message : `穿透${label}单据失败`;
        void sdk.ui.toast('error', msg);
      });
    },
    [entity, sdk],
  );

  const columns = useMemo<ReadonlyArray<TreeTableColumn<OrgTreeNode>>>(
    () => [
      {
        key: 'name',
        title: '业务单元 / 部门名称',
        width: 225,
        fixed: 'left',
        render: (node, meta) => (
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            {node.nodeKind === 'org' ? (
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
            ) : (
              <FolderTree className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">
              {meta.query && meta.isMatched ? (
                <HighlightText text={node.name} query={meta.query} />
              ) : (
                node.name
              )}
            </span>
          </span>
        ),
      },
      {
        key: 'code',
        title: '编码',
        width: 102,
        render: (node, meta) => (
          <span className="font-mono text-xs text-slate-500">
            {meta.query && meta.isMatched ? (
              <HighlightText text={node.code} query={meta.query} />
            ) : (
              node.code
            )}
          </span>
        ),
      },
      { key: 'childCount', title: '下级', width: 64, numeric: true, decimals: 0 },
      { key: 'directBillCount', title: '本级单', width: 72, numeric: true, decimals: 0 },
      { key: 'rollupBillCount', title: '汇总单', width: 72, numeric: true, decimals: 0 },
      {
        key: 'rollupAmount',
        title: `汇总${entityLabel}金额`,
        width: 146,
        numeric: true,
        decimals: 2,
        render: (node) => (
          <span
            className={
              node.rollupAmount > 0
                ? 'font-medium text-slate-900 tabular-nums'
                : 'text-slate-400 tabular-nums'
            }
          >
            {formatMoney(node.rollupAmount, { currency: '¥' })}
          </span>
        ),
      },
      {
        key: 'action',
        title: '穿透',
        width: 68,
        align: 'center',
        ellipsis: false,
        render: (node) =>
          node.orgId ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDrilldownOrg(node.orgId, node.name);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <span>单据</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          ) : (
            <span className="text-xs text-slate-300">-</span>
          ),
      },
    ],
    [entityLabel, handleDrilldownOrg],
  );

  const summaryRow = useMemo(
    () => ({
      name: `合计（${orgsQuery.items.length} 组织 / ${deptsQuery.items.length} 部门）`,
      directBillCount: totalDirectBills.toLocaleString(),
      rollupBillCount: totalDirectBills.toLocaleString(),
      rollupAmount: (
        <span className="text-primary tabular-nums">
          {formatMoney(totalDirectAmount, { currency: '¥' })}
        </span>
      ),
    }),
    [deptsQuery.items.length, orgsQuery.items.length, totalDirectAmount, totalDirectBills],
  );

  const memberPreviewText = useMemo(() => {
    if (!selectedNode) return null;
    if (membersQuery.loading) return '正在加载成员...';
    if (membersQuery.error) return '成员加载失败';
    if (membersQuery.items.length === 0) return '暂无在职业务成员';
    const previewNames = membersQuery.items
      .slice(0, 4)
      .map((u) => `${u.name}${u.isMainJob === false ? '(兼)' : ''}`)
      .join('、');
    const suffix =
      membersQuery.items.length > 4 || membersQuery.truncated
        ? ` 等 ${membersQuery.items.length}${membersQuery.truncated ? '+' : ''} 人`
        : `（${membersQuery.items.length} 人）`;
    return `${previewNames}${suffix}`;
  }, [membersQuery.error, membersQuery.items, membersQuery.loading, membersQuery.truncated, selectedNode]);

  return (
    <div className="space-y-3">
      {Boolean(error) && (
        <ErrorBanner
          error={error}
          title="加载组织与部门目录失败"
          onRetry={() => {
            orgsQuery.reload();
            deptsQuery.reload();
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[290px_minmax(0,1fr)]">
        <Tree
          nodes={nodes}
          height={586}
          expandedIds={expandedIds}
          onExpandedIdsChange={setExpandedIds}
          selectedId={selectedId}
          onSelect={(id) => setSelectedId(id)}
          searchable
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          searchPlaceholder="搜索组织、部门或拼音（如 cwb / csbm）..."
          getSearchText={(node) => `${node.name} ${node.code}`}
          renderExtra={(node) =>
            node.rollupBillCount > 0 ? (
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 tabular-nums">
                {node.rollupBillCount} 单
              </span>
            ) : node.childCount > 0 ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 tabular-nums">
                {node.childCount}
              </span>
            ) : null
          }
        />

        <TreeTable
          nodes={nodes}
          columns={columns}
          height={596}
          loading={loading}
          expandedIds={expandedIds}
          onExpandedIdsChange={setExpandedIds}
          selectedId={selectedId}
          onRowClick={(node) => setSelectedId(node.id)}
          searchQuery={searchQuery}
          getSearchText={(node) => `${node.name} ${node.code}`}
          summaryRow={summaryRow}
          statusBarExtra={
            selectedNode ? (
              <div className="inline-flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span>{memberPreviewText}</span>
                </span>
                {selectedNode.orgId && (
                  <button
                    type="button"
                    onClick={() => handleDrilldownOrg(selectedNode.orgId, selectedNode.name)}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <span>查看「{selectedNode.name}」{entityLabel}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            ) : (
              <span>点击左侧业务单元或部门可经 sdk.directory.listUsers 联动预览在职成员</span>
            )
          }
        />
      </div>
    </div>
  );
};
