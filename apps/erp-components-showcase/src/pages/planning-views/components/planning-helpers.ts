import { formatDate, formatMoney } from '../../../../../../components/primitives';
import type {
  KanbanCard,
  KanbanCardPriority,
  KanbanColumn,
} from '../../../../../../components/data-views/kanban';
import type {
  CalendarEvent,
  CalendarEventColor,
} from '../../../../../../components/data-views/calendar';
import type { GanttTask } from '../../../../../../components/data-views/gantt';

export type PlanningEntity = 'ArContract' | 'PurOrder';

export interface RawPlanningBill {
  id: string;
  code?: string | null;
  billStatus?: string | null;
  businessDate?: string | number | null;
  planArrivalDate?: string | number | null;
  originAmount?: number | string | null;
  vendor?: { name?: string | null } | null;
  customer?: { name?: string | null } | null;
  createdOrgId?: string | null;
  createdOrg?: { name?: string | null } | null;
  description?: string | null;
}

export const PLANNING_ENTITY_OPTIONS: ReadonlyArray<{
  entity: PlanningEntity;
  label: string;
  cpLabel: string;
}> = [
  { entity: 'ArContract', label: '销售合同', cpLabel: '客户' },
  { entity: 'PurOrder', label: '采购订单', cpLabel: '供应商' },
];

export const KANBAN_COLUMNS: ReadonlyArray<KanbanColumn> = [
  { id: 'draft', title: '草稿待提交', color: '#64748b', wipLimit: 25 },
  { id: 'in-progress', title: '已提交 / 审批中', color: '#2563eb', wipLimit: 20 },
  { id: 'effective', title: '已生效执行', color: '#10b981' },
  { id: 'archived', title: '已关闭 / 撤回', color: '#f59e0b' },
];

const STATUS_META: Record<
  string,
  { label: string; columnId: string; color: CalendarEventColor; ganttColor: string; progress: number }
> = {
  'BillStatus.draft': {
    label: '草稿',
    columnId: 'draft',
    color: 'slate',
    ganttColor: '#64748b',
    progress: 20,
  },
  'BillStatus.submitted': {
    label: '已提交',
    columnId: 'in-progress',
    color: 'blue',
    ganttColor: '#3b82f6',
    progress: 55,
  },
  'BillStatus.approving': {
    label: '审批中',
    columnId: 'in-progress',
    color: 'violet',
    ganttColor: '#6366f1',
    progress: 70,
  },
  'BillStatus.effective': {
    label: '已生效',
    columnId: 'effective',
    color: 'emerald',
    ganttColor: '#10b981',
    progress: 100,
  },
  'BillStatus.closed': {
    label: '已关闭',
    columnId: 'archived',
    color: 'amber',
    ganttColor: '#f59e0b',
    progress: 100,
  },
  'BillStatus.recalled': {
    label: '已撤回',
    columnId: 'archived',
    color: 'rose',
    ganttColor: '#f59e0b',
    progress: 30,
  },
};

function getStatusMeta(status?: string | null) {
  if (status && STATUS_META[status]) return STATUS_META[status];
  return {
    label: status?.replace(/^BillStatus\./, '') || '其它',
    columnId: 'archived',
    color: 'amber' as CalendarEventColor,
    ganttColor: '#64748b',
    progress: 40,
  };
}

function getCounterpartName(bill: RawPlanningBill, entity: PlanningEntity): string {
  const raw = entity === 'PurOrder' ? bill.vendor?.name : bill.customer?.name;
  return raw?.trim() || (entity === 'PurOrder' ? '未指定供应商' : '未指定客户');
}

function parseIsoDateKey(raw?: string | number | null): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const formatted = formatDate(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return null;
  return formatted;
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays, 0, 0, 0, 0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function daysBetweenKeys(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
}

function resolvePriority(amount: number): KanbanCardPriority {
  if (amount >= 100_000) return 'urgent';
  if (amount >= 10_000) return 'high';
  if (amount > 0) return 'medium';
  return 'low';
}

export interface BillKanbanCard extends KanbanCard {
  billId: string;
  orgName: string;
}

export function buildKanbanCards(
  bills: ReadonlyArray<RawPlanningBill>,
  entity: PlanningEntity,
): BillKanbanCard[] {
  const out: BillKanbanCard[] = [];
  const slice = bills.slice(0, 60);

  for (const bill of slice) {
    const meta = getStatusMeta(bill.billStatus);
    const cpName = getCounterpartName(bill, entity);
    const orgName = bill.createdOrg?.name?.trim() || '未分配组织';
    const rawAmount = Number(bill.originAmount ?? 0);
    const amount = Number.isFinite(rawAmount) ? rawAmount : 0;
    const dateKey = parseIsoDateKey(bill.businessDate) ?? undefined;
    const desc = bill.description?.trim();
    const title = desc ? `${cpName} · ${desc}` : cpName;

    out.push({
      id: bill.id,
      billId: bill.id,
      columnId: meta.columnId,
      code: bill.code?.trim() || bill.id,
      title,
      amount,
      amountText: formatMoney(amount, { currency: '¥' }),
      assignee: orgName,
      orgName,
      dueDate: dateKey,
      priority: resolvePriority(amount),
      tags: [{ label: meta.label, color: meta.color }],
    });
  }

  return out;
}

export interface BillCalendarEvent extends CalendarEvent {
  billId: string;
}

export function buildCalendarData(
  bills: ReadonlyArray<RawPlanningBill>,
  entity: PlanningEntity,
): { events: BillCalendarEvent[]; anchorDate: string } {
  const events: BillCalendarEvent[] = [];
  const monthCounts = new Map<string, number>();

  for (const bill of bills) {
    const startKey = parseIsoDateKey(bill.businessDate);
    if (!startKey) continue;

    const meta = getStatusMeta(bill.billStatus);
    const cpName = getCounterpartName(bill, entity);
    const orgName = bill.createdOrg?.name?.trim() || '未分配组织';
    const rawAmount = Number(bill.originAmount ?? 0);
    const amount = Number.isFinite(rawAmount) ? rawAmount : 0;

    let endKey = startKey;
    const arrivalKey = parseIsoDateKey(bill.planArrivalDate);
    if (arrivalKey) {
      const span = daysBetweenKeys(startKey, arrivalKey);
      if (span > 0 && span <= 14) {
        endKey = arrivalKey;
      }
    }

    const ym = startKey.slice(0, 7);
    monthCounts.set(ym, (monthCounts.get(ym) ?? 0) + 1);

    events.push({
      id: bill.id,
      billId: bill.id,
      title: `${bill.code?.trim() || bill.id} · ${cpName}`,
      start: startKey,
      end: endKey,
      allDay: true,
      color: meta.color,
      statusLabel: meta.label,
      description: `${orgName} · ${formatMoney(amount, { currency: '¥' })}`,
    });
  }

  // Pick the most recent month that has >= 2 events so the initial month grid is rich
  const sortedMonths = Array.from(monthCounts.keys()).sort((a, b) => b.localeCompare(a));
  const bestMonth =
    sortedMonths.find((ym) => (monthCounts.get(ym) ?? 0) >= 2) ?? sortedMonths[0];
  const anchorDate = bestMonth
    ? `${bestMonth}-01`
    : new Date().toISOString().slice(0, 10);

  return { events, anchorDate };
}

export interface BillGanttTask extends GanttTask {
  billId?: string;
  orgId?: string;
}

export function buildGanttTasks(
  bills: ReadonlyArray<RawPlanningBill>,
  entity: PlanningEntity,
): BillGanttTask[] {
  const datedBills = bills
    .map((bill) => ({ bill, dateKey: parseIsoDateKey(bill.businessDate) }))
    .filter((item): item is { bill: RawPlanningBill; dateKey: string } => item.dateKey !== null)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  if (datedBills.length === 0) return [];

  // Keep a focused recent window (within 180 days of latest bill when >= 6 records exist)
  const latestKey = datedBills[0].dateKey;
  const recentWindow = datedBills.filter(
    (item) => daysBetweenKeys(item.dateKey, latestKey) <= 180,
  );
  const selected = (recentWindow.length >= 6 ? recentWindow : datedBills).slice(0, 18);

  // Group by organization into WBS summary phases
  const byOrg = new Map<
    string,
    { orgId: string; orgName: string; items: Array<{ bill: RawPlanningBill; dateKey: string }> }
  >();

  for (const item of selected) {
    const orgId = item.bill.createdOrgId || '__unassigned__';
    const orgName = item.bill.createdOrg?.name?.trim() || '未分配组织';
    let group = byOrg.get(orgId);
    if (!group) {
      group = { orgId, orgName, items: [] };
      byOrg.set(orgId, group);
    }
    group.items.push(item);
  }

  const tasks: BillGanttTask[] = [];

  for (const group of byOrg.values()) {
    // Sort chronological inside each org phase for clean waterfall & FS links
    const chrono = [...group.items].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const summaryId = `org:${group.orgId}`;

    let minStart = chrono[0].dateKey;
    let maxEnd = chrono[0].dateKey;
    let progressSum = 0;

    const childTasks: BillGanttTask[] = [];
    let prevTaskId: string | null = null;
    let prevEndKey: string | null = null;

    for (const { bill, dateKey } of chrono) {
      const meta = getStatusMeta(bill.billStatus);
      const cpName = getCounterpartName(bill, entity);
      const rawAmount = Number(bill.originAmount ?? 0);
      const amount = Number.isFinite(rawAmount) ? rawAmount : 0;

      const arrivalKey = parseIsoDateKey(bill.planArrivalDate);
      let endKey = addDaysToKey(
        dateKey,
        meta.columnId === 'effective' ? 14 : meta.columnId === 'in-progress' ? 10 : 7,
      );
      if (arrivalKey) {
        const span = daysBetweenKeys(dateKey, arrivalKey);
        if (span >= 2 && span <= 45) {
          endKey = arrivalKey;
        }
      }

      const isMilestone = bill.billStatus === 'BillStatus.closed';
      if (isMilestone) {
        endKey = dateKey;
      }

      if (dateKey < minStart) minStart = dateKey;
      if (endKey > maxEnd) maxEnd = endKey;
      progressSum += meta.progress;

      const deps: string[] = [];
      if (prevTaskId && prevEndKey) {
        const gap = daysBetweenKeys(prevEndKey, dateKey);
        if (gap >= -3 && gap <= 35) {
          deps.push(prevTaskId);
        }
      }

      childTasks.push({
        id: bill.id,
        billId: bill.id,
        orgId: group.orgId,
        parentId: summaryId,
        code: bill.code?.trim() || bill.id,
        name: `${cpName} · ${formatMoney(amount, { currency: '¥' })}`,
        startDate: dateKey,
        endDate: endKey,
        actualStartDate: meta.columnId === 'effective' ? dateKey : undefined,
        actualEndDate:
          meta.columnId === 'effective' ? addDaysToKey(dateKey, 10) : undefined,
        progress: meta.progress,
        type: isMilestone ? 'milestone' : 'task',
        dependencies: deps.length > 0 ? deps : undefined,
        assignee: cpName,
        color: meta.ganttColor,
        statusLabel: meta.label,
      });

      prevTaskId = bill.id;
      prevEndKey = endKey;
    }

    tasks.push({
      id: summaryId,
      orgId: group.orgId,
      parentId: null,
      name: `${group.orgName}（${chrono.length} 单）`,
      startDate: minStart,
      endDate: maxEnd,
      progress: Math.round(progressSum / chrono.length),
      type: 'summary',
    });

    tasks.push(...childTasks);
  }

  return tasks;
}
