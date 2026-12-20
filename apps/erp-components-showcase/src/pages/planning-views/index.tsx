import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { CalendarDays, GanttChartSquare, Kanban, RefreshCw } from 'lucide-react';
import '../../styles/globals.css';
import { ErrorBanner } from '../../../../../components/primitives';
import { openBillList, openBillRecord } from '../../../../../components/erp/nav-drilldown';
import { KanbanBoard } from '../../../../../components/data-views/kanban';
import { CalendarView } from '../../../../../components/data-views/calendar';
import { GanttChart } from '../../../../../components/data-views/gantt';
import { ShowcaseHeader } from '../../components/ShowcaseHeader';
import {
  KANBAN_COLUMNS,
  PLANNING_ENTITY_OPTIONS,
  buildCalendarData,
  buildGanttTasks,
  buildKanbanCards,
  type BillGanttTask,
  type PlanningEntity,
  type RawPlanningBill,
} from './components/planning-helpers';

export interface PlanningViewsPageProps {
  sdk: ExtAppSdk;
}

type PlanningSubTab = 'kanban' | 'calendar' | 'gantt';

const SUB_TABS: ReadonlyArray<{
  key: PlanningSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'kanban', label: '看板视图', icon: Kanban },
  { key: 'calendar', label: '日历视图', icon: CalendarDays },
  { key: 'gantt', label: '甘特图', icon: GanttChartSquare },
];

export default function PlanningViewsPage({ sdk }: PlanningViewsPageProps) {
  const [subTab, setSubTab] = useState<PlanningSubTab>('kanban');
  const [entity, setEntity] = useState<PlanningEntity>('ArContract');
  const [bills, setBills] = useState<RawPlanningBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [calendarDate, setCalendarDate] = useState<Date | string | undefined>(undefined);

  const entityCfg =
    PLANNING_ENTITY_OPTIONS.find((item) => item.entity === entity) ?? PLANNING_ENTITY_OPTIONS[0];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const cpField = entity === 'PurOrder' ? 'vendor.name' : 'customer.name';
    const fields = [
      'id',
      'code',
      'billStatus',
      'businessDate',
      'originAmount',
      cpField,
      'createdOrgId',
      'createdOrg.name',
      'description',
      ...(entity === 'PurOrder' ? ['planArrivalDate'] : []),
    ];
    try {
      const res = await sdk.data.findMany<RawPlanningBill>(entity, {
        fields,
        sorts: [{ field: 'businessDate', desc: true }],
        limit: 120,
        signal: sdk.lifecycle.signal,
      });
      setBills([...(res.items ?? [])]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [entity, sdk]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const kanbanCards = useMemo(() => buildKanbanCards(bills, entity), [bills, entity]);
  const calendarData = useMemo(() => buildCalendarData(bills, entity), [bills, entity]);
  const ganttTasks = useMemo(() => buildGanttTasks(bills, entity), [bills, entity]);

  useEffect(() => {
    if (calendarData.events.length > 0) {
      setCalendarDate(calendarData.anchorDate);
    }
  }, [calendarData.anchorDate, calendarData.events.length]);

  const handleOpenBill = useCallback(
    (billId: string) => {
      void openBillRecord(entity, billId, undefined, sdk).catch((err) => {
        const msg = err instanceof Error ? err.message : '穿透打开单据失败';
        void sdk.ui.toast('error', msg);
      });
    },
    [entity, sdk],
  );

  // 只读安全回滚演示：拖拽不修改真实生产单据状态，触发组件自动回滚
  const handleSafeKanbanMove = useCallback(async () => {
    await new Promise((resolve) => setTimeout(resolve, 260));
    throw new Error('只读演示保护：单据状态变更须通过审批流引擎执行，已自动回滚原列');
  }, []);

  const handleSafeGanttReschedule = useCallback(async () => {
    await new Promise((resolve) => setTimeout(resolve, 260));
    throw new Error('只读演示保护：单据排期受业务规则保护，已自动回滚原计划日期');
  }, []);

  const handleGanttTaskClick = useCallback(
    (task: BillGanttTask) => {
      if (task.billId) {
        handleOpenBill(task.billId);
        return;
      }
      if (task.orgId && task.orgId !== '__unassigned__') {
        void openBillList(
          entity,
          { criterias: [{ field: 'createdOrgId', op: 'eq', value: task.orgId }], autoload: true },
          sdk,
        ).catch((err) => {
          const msg = err instanceof Error ? err.message : '穿透组织单据列表失败';
          void sdk.ui.toast('error', msg);
        });
      }
    },
    [entity, handleOpenBill, sdk],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ShowcaseHeader
        sdk={sdk}
        activePage="planning-views"
        extra={
          <>
            <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
              {PLANNING_ENTITY_OPTIONS.map((item) => (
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

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadData()}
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
            aria-label="看板与排期视图切换"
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
            {entityCfg.label} {bills.length.toLocaleString()} 条 · 点击穿透单据 · 拖拽演示安全回滚
          </span>
        </div>

        {Boolean(error) && (
          <ErrorBanner error={error} title="加载排期视图数据失败" onRetry={() => void loadData()} />
        )}

        {subTab === 'kanban' && (
          <KanbanBoard
            columns={KANBAN_COLUMNS}
            cards={kanbanCards}
            sumField="amount"
            columnWidth={316}
            height={610}
            loading={loading}
            onCardClick={(card) => handleOpenBill(card.billId)}
            onMoveCard={handleSafeKanbanMove}
            onMoveError={(err) => {
              const msg = err instanceof Error ? err.message : '已自动回滚';
              void sdk.ui.toast('info', msg);
            }}
          />
        )}

        {subTab === 'calendar' && (
          <CalendarView
            events={calendarData.events}
            defaultView="month"
            date={calendarDate}
            onDateChange={(nextDate) => setCalendarDate(nextDate)}
            loading={loading}
            onEventClick={(ev) => handleOpenBill(ev.billId)}
          />
        )}

        {subTab === 'gantt' && (
          <GanttChart
            tasks={ganttTasks}
            defaultZoom="month"
            editable
            height={560}
            sidebarWidth={300}
            loading={loading}
            onTaskClick={handleGanttTaskClick}
            onTaskDatesChange={handleSafeGanttReschedule}
            onTaskDatesError={(err) => {
              const msg = err instanceof Error ? err.message : '已自动回滚原计划日期';
              void sdk.ui.toast('info', msg);
            }}
          />
        )}
      </main>
    </div>
  );
}
