import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { GitFork, LayoutGrid, RefreshCw, Table2 } from 'lucide-react';
import '../../styles/globals.css';
import { ErrorBanner } from '../../../../../components/primitives';
import { openBillList, openBillRecord } from '../../../../../components/erp/nav-drilldown';
import { MultiLevelTable } from '../../../../../components/data-views/multi-level-table';
import { ShowcaseHeader } from '../../components/ShowcaseHeader';
import {
  GRID_ENTITY_OPTIONS,
  type GridEntity,
  type RawGridBill,
} from './components/grid-helpers';
import {
  buildMultiLevelColumns,
  buildMultiLevelReportData,
} from './components/multi-level-helpers';
import { VirtualBillPanel } from './components/VirtualBillPanel';
import { OrgTreePanel } from './components/OrgTreePanel';

export interface VirtualGridPageProps {
  sdk: ExtAppSdk;
}

type GridSubTab = 'virtual' | 'multi-level' | 'tree';

const SUB_TABS: ReadonlyArray<{
  key: GridSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'virtual', label: '虚拟表格', icon: Table2 },
  { key: 'multi-level', label: '多级表头', icon: LayoutGrid },
  { key: 'tree', label: '树形结构', icon: GitFork },
];

export default function VirtualGridPage({ sdk }: VirtualGridPageProps) {
  const [subTab, setSubTab] = useState<GridSubTab>('virtual');
  const [entity, setEntity] = useState<GridEntity>('PurOrder');
  const [multiplier, setMultiplier] = useState<1 | 20>(1);
  const [rawRows, setRawRows] = useState<RawGridBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [refreshToken, setRefreshToken] = useState(0);

  const entityCfg =
    GRID_ENTITY_OPTIONS.find((item) => item.entity === entity) ?? GRID_ENTITY_OPTIONS[0];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const cpField = entity === 'PurOrder' ? 'vendor.name' : 'customer.name';
    try {
      const res = await sdk.data.findMany<RawGridBill>(entity, {
        fields: [
          'id',
          'code',
          'billStatus',
          'businessDate',
          'originAmount',
          cpField,
          'createdOrgId',
          'createdOrg.name',
          'attachmentsCount',
          'commentsCount',
          'description',
        ],
        sorts: [{ field: 'businessDate', desc: true }],
        limit: 200,
        signal: sdk.lifecycle.signal,
      });
      setRawRows([...(res.items ?? [])]);
      setSelectedKeys([]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [entity, sdk]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleOpenRecord = useCallback(
    (billId: string) => {
      void openBillRecord(entity, billId, undefined, sdk).catch((err) => {
        const msg = err instanceof Error ? err.message : '穿透打开单据失败';
        void sdk.ui.toast('error', msg);
      });
    },
    [entity, sdk],
  );

  const multiLevelColumns = useMemo(
    () => buildMultiLevelColumns(entityCfg.cpLabel),
    [entityCfg.cpLabel],
  );

  const multiLevelData = useMemo(
    () => buildMultiLevelReportData(rawRows, entity),
    [rawRows, entity],
  );

  const handleRefreshAll = () => {
    void loadData();
    setRefreshToken((v) => v + 1);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ShowcaseHeader
        sdk={sdk}
        activePage="virtual-grid"
        extra={
          <>
            <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
              {GRID_ENTITY_OPTIONS.map((item) => (
                <button
                  key={item.entity}
                  type="button"
                  onClick={() => setEntity(item.entity)}
                  className={`h-7 rounded px-2.5 text-xs font-medium transition-colors ${
                    item.entity === entity
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {subTab === 'virtual' && (
              <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMultiplier(1);
                    setSelectedKeys([]);
                  }}
                  className={`h-7 rounded px-2.5 text-xs font-medium transition-colors ${
                    multiplier === 1
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  1x 真实数据
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMultiplier(20);
                    setSelectedKeys([]);
                  }}
                  className={`h-7 rounded px-2.5 text-xs font-medium transition-colors ${
                    multiplier === 20
                      ? 'bg-amber-600 text-white'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  20x 性能压测
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleRefreshAll}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>刷新</span>
            </button>
          </>
        }
      />

      <main className="mx-auto max-w-[1600px] space-y-3 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="表格与树形视图切换"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1 shadow-soft"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.key === subTab;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.key)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-muted-foreground tabular-nums">
            样本：{entityCfg.label} {rawRows.length.toLocaleString()} 条
          </span>
        </div>

        {Boolean(error) && (
          <ErrorBanner error={error} title="加载单据数据失败" onRetry={() => void loadData()} />
        )}

        {subTab === 'virtual' && (
          <VirtualBillPanel
            entity={entity}
            cpLabel={entityCfg.cpLabel}
            rawRows={rawRows}
            multiplier={multiplier}
            loading={loading}
            selectedKeys={selectedKeys}
            onSelectedKeysChange={setSelectedKeys}
            onOpenRecord={handleOpenRecord}
          />
        )}

        {subTab === 'multi-level' && (
          <MultiLevelTable
            columns={multiLevelColumns}
            data={multiLevelData.rows}
            rowKey="rowKey"
            height={610}
            loading={loading}
            summaryRow={multiLevelData.summaryRow}
            rowClassName={(row) =>
              row.isSubtotal ? 'bg-blue-50/50 font-semibold text-slate-900' : undefined
            }
            onRowClick={(row) => {
              if (!row.orgId || row.orgId === '__unassigned__') return;
              void openBillList(
                entity,
                { criterias: [{ field: 'createdOrgId', op: 'eq', value: row.orgId }], autoload: true },
                sdk,
              ).catch((err) => {
                const msg = err instanceof Error ? err.message : '穿透组织单据列表失败';
                void sdk.ui.toast('error', msg);
              });
            }}
          />
        )}

        {subTab === 'tree' && (
          <OrgTreePanel
            sdk={sdk}
            entity={entity}
            entityLabel={entityCfg.label}
            bills={rawRows}
            refreshToken={refreshToken}
          />
        )}
      </main>
    </div>
  );
}
