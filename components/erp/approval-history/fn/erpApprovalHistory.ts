/**
 * 单据审批历史查询 JSF 模板（拷贝至工程 functions/erpApprovalHistory.ts 并注册到 app.manifest.json）。
 *
 * 能力说明：
 * 1. 查询 UserTask 与 UserTaskEvent（过滤隐藏与通知型节点）；
 * 2. 若部分事件仅含 userId/agentUserId 而缺少姓名，批量反查 User 实体补齐展示名；
 * 3. 输出按「待审批置顶 + 严格时间倒序」排序的标准审批时间线。
 */

export interface ApprovalHistoryPayload {
  objectType?: string;
  objectId?: string;
}

const SAFE_ENTITY_RE = /^[A-Za-z][A-Za-z0-9_]{1,63}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const ACTION_LABELS: Record<string, string> = {
  manualSubmit: '提交审批',
  userAgree: '审批同意',
  userDeny: '驳回至提交人',
  userBack: '退回节点',
  manualRestart: '撤回单据',
  manualWithdraw: '反审/弃审',
  manualClose: '关闭单据',
  manualAbort: '作废单据',
  statusEffective: '审批通过生效',
  processFinished: '流程审批通过',
  userPreAdd: '前加签',
  userPostAdd: '后加签',
  approve: '待审批',
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeText(v: unknown, fallback = '', maxLen = 500): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  }
  return fallback;
}

function safeNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v.trim());
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function parseTimeMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{10,15}$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : 0;
    }
    const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
    const ms = Date.parse(normalized);
    if (Number.isFinite(ms)) return ms;
    const fallback = Date.parse(trimmed);
    return Number.isFinite(fallback) ? fallback : 0;
  }
  return 0;
}

function resolveActionName(actionObj: unknown, fallback: string): string {
  if (isRecord(actionObj)) {
    const name = safeText(actionObj.name, '', 64);
    if (name) return name;
    const val = safeText(actionObj.value, '', 64);
    if (val && ACTION_LABELS[val]) return ACTION_LABELS[val];
    if (val) return val;
  }
  return fallback;
}

function extractGraphqlRoot(res: JsfRestResponse<unknown> | undefined | null): Record<string, unknown> {
  if (!res || !isRecord(res.data)) return {};
  if (isRecord(res.data.data)) return res.data.data;
  return res.data;
}

async function lookupUserNames(userIds: Set<string>): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const validIds = Array.from(userIds).filter((id) => SAFE_ID_RE.test(id)).slice(0, 100);
  if (validIds.length === 0) return map;

  const inClause = validIds.map((id) => `'${id}'`).join(',');
  const res = await graphql(`query {
    users: User(criteriaStr: "id in (${inClause})", maxResult: 100) {
      id
      name
    }
  }`);
  if (!res || res.status !== 'success') return map;
  const root = extractGraphqlRoot(res);
  const users = Array.isArray(root.users) ? root.users : [];
  for (const u of users) {
    if (isRecord(u) && typeof u.id === 'string' && typeof u.name === 'string' && u.name.trim()) {
      map.set(u.id, u.name.trim());
    }
  }
  return map;
}

export default async function main(payload: ApprovalHistoryPayload) {
  const objectType = safeText(payload?.objectType, '', 64);
  const objectId = safeText(payload?.objectId, '', 64);

  if (!objectType || !SAFE_ENTITY_RE.test(objectType)) {
    return { success: false, code: 'INVALID_OBJECT_TYPE', message: '请提供合法的业务实体名' };
  }
  if (!objectId || !SAFE_ID_RE.test(objectId)) {
    return { success: false, code: 'INVALID_OBJECT_ID', message: '请提供合法的单据 ID' };
  }

  const gql = `query {
    userTasks: UserTask(
      criteriaStr: "objectId = '${objectId}' and (isHidden = false or isHidden is null)",
      sorts: [{ name: "createdTime", isDesending: true }, { name: "ordinal", isDesending: true }],
      maxResult: 100
    ) {
      id ordinal taskName billStatus isActed isDenied createdTime
      action { id name value }
      taskType { id name value }
    }
    userTaskEvents: UserTaskEvent(
      criteriaStr: "userTask.objectId = '${objectId}' and (userTask.isHidden = false or userTask.isHidden is null)",
      sorts: [{ name: "createdTime", isDesending: true }],
      maxResult: 200
    ) {
      id userTaskId userId agentUserId isActed isAutoAction actionDate description createdTime
      user { id name }
      agentUser { id name }
      action { id name value }
      userTask { id ordinal taskName billStatus isActed isDenied taskType { id name value } }
    }
  }`;

  let gqlRes: JsfRestResponse<unknown>;
  try {
    gqlRes = await graphql(gql);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'GRAPHQL_EXCEPTION', message: `查询审批记录异常：${msg}` };
  }

  if (!gqlRes || gqlRes.status !== 'success') {
    return {
      success: false,
      code: safeText(gqlRes?.code, 'GRAPHQL_FAILED', 64),
      message: safeText(gqlRes?.message, '查询审批记录失败', 300),
    };
  }

  const root = extractGraphqlRoot(gqlRes);
  const rawTasks = Array.isArray(root.userTasks) ? root.userTasks : [];
  const rawEvents = Array.isArray(root.userTaskEvents) ? root.userTaskEvents : [];

  // 收集缺少姓名的 userId / agentUserId，批量反查 User 实体
  const missingUserIds = new Set<string>();
  for (const ev of rawEvents) {
    if (!isRecord(ev)) continue;
    const uObj = isRecord(ev.user) ? ev.user : null;
    const uId = safeText(ev.userId || uObj?.id, '', 64);
    if (uId && !safeText(uObj?.name, '', 64)) missingUserIds.add(uId);

    const aObj = isRecord(ev.agentUser) ? ev.agentUser : null;
    const aId = safeText(ev.agentUserId || aObj?.id, '', 64);
    if (aId && !safeText(aObj?.name, '', 64)) missingUserIds.add(aId);
  }
  const userNameMap = await lookupUserNames(missingUserIds);

  const entries: Array<{
    pendingPriority: number;
    timeMs: number;
    ordinal: number;
    createdTimeMs: number;
    item: Record<string, unknown>;
  }> = [];
  const coveredTaskIds = new Set<string>();

  for (const ev of rawEvents) {
    if (!isRecord(ev)) continue;
    const task = isRecord(ev.userTask) ? ev.userTask : null;
    const taskTypeVal =
      task && isRecord(task.taskType) ? safeText(task.taskType.value, '', 48) : '';
    if (taskTypeVal === 'notice' || taskTypeVal === 'processNotice') continue;

    const taskId = safeText(ev.userTaskId || task?.id, '', 64);
    if (taskId) coveredTaskIds.add(taskId);

    const actionObj = isRecord(ev.action) ? ev.action : null;
    const actionVal = safeText(actionObj?.value, '', 48);
    const isActed = ev.isActed === true;
    const isDenied =
      actionVal === 'userDeny' ||
      actionVal === 'userBack' ||
      (!actionVal && task?.isDenied === true);
    const isRecalled = actionVal === 'manualRestart' || actionVal === 'manualWithdraw';

    let status: 'done' | 'pending' | 'denied' | 'recalled' = 'pending';
    if (isDenied) status = 'denied';
    else if (isRecalled) status = 'recalled';
    else if (isActed) status = 'done';

    const userObj = isRecord(ev.user) ? ev.user : null;
    const userId = safeText(ev.userId || userObj?.id, '', 64);
    const actorName = safeText(
      userObj?.name || (userId ? userNameMap.get(userId) : ''),
      '系统/流程引擎',
      64,
    );

    const agentObj = isRecord(ev.agentUser) ? ev.agentUser : null;
    const agentId = safeText(ev.agentUserId || agentObj?.id, '', 64);
    const agentName = safeText(
      agentObj?.name || (agentId ? userNameMap.get(agentId) : ''),
      '',
      64,
    );

    const timeRaw = ev.actionDate || ev.createdTime || null;
    const timeMs = parseTimeMs(timeRaw);
    const createdTimeMs = parseTimeMs(ev.createdTime);
    const ordinal = safeNumber(task?.ordinal, 0);
    const pendingPriority = status === 'pending' && task?.isActed !== true ? 1 : 0;

    entries.push({
      pendingPriority,
      timeMs,
      ordinal,
      createdTimeMs,
      item: {
        id: safeText(ev.id, taskId || `ev-${entries.length}`, 64),
        taskId,
        nodeName: safeText(task?.taskName, isActed ? '审批节点' : '待审批节点', 120),
        actorId: userId,
        actorName,
        ...(agentName ? { agentName } : {}),
        actionValue: actionVal,
        actionName: resolveActionName(actionObj, isActed ? '已处理' : '待审批'),
        status,
        time: timeRaw,
        timeMs,
        ordinal,
        comment: safeText(ev.description, '', 500),
        isAutoAction: ev.isAutoAction === true,
      },
    });
  }

  for (const t of rawTasks) {
    if (!isRecord(t)) continue;
    const taskId = safeText(t.id, '', 64);
    if (taskId && coveredTaskIds.has(taskId)) continue;
    const taskTypeVal = isRecord(t.taskType) ? safeText(t.taskType.value, '', 48) : '';
    if (taskTypeVal === 'notice' || taskTypeVal === 'processNotice') continue;

    const actionObj = isRecord(t.action) ? t.action : null;
    const actionVal = safeText(actionObj?.value, '', 48);
    const isActed = t.isActed === true;
    const isDenied = t.isDenied === true || actionVal === 'userDeny' || actionVal === 'userBack';
    const isRecalled = actionVal === 'manualRestart' || actionVal === 'manualWithdraw';
    const status: 'done' | 'pending' | 'denied' | 'recalled' = isDenied
      ? 'denied'
      : isRecalled
        ? 'recalled'
        : isActed
          ? 'done'
          : 'pending';

    const timeRaw = t.createdTime || null;
    const timeMs = parseTimeMs(timeRaw);
    const ordinal = safeNumber(t.ordinal, 0);
    const pendingPriority = status === 'pending' ? 1 : 0;

    entries.push({
      pendingPriority,
      timeMs,
      ordinal,
      createdTimeMs: timeMs,
      item: {
        id: taskId || `task-${entries.length}`,
        taskId,
        nodeName: safeText(t.taskName, '流程节点', 120),
        actorName: isActed ? '已办节点' : '待审节点',
        actionValue: actionVal,
        actionName: resolveActionName(actionObj, isActed ? '已处理' : '等待处理'),
        status,
        time: timeRaw,
        timeMs,
        ordinal,
        comment: '',
        isAutoAction: false,
      },
    });
  }

  // 待办置顶 + 严格时间倒序
  entries.sort((a, b) => {
    if (b.pendingPriority !== a.pendingPriority) return b.pendingPriority - a.pendingPriority;
    if (b.timeMs !== a.timeMs) return b.timeMs - a.timeMs;
    if (b.ordinal !== a.ordinal) return b.ordinal - a.ordinal;
    return b.createdTimeMs - a.createdTimeMs;
  });

  const items = entries.map((e) => e.item);
  return {
    success: true,
    objectType,
    objectId,
    count: items.length,
    items,
  };
}
