import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getExtAppSdk } from '@77hub/app-sdk';
import { parseTimestampMs } from '../../primitives';
import type { ApprovalHistoryItem, UseApprovalHistoryOptions } from './types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * 统一按「待审批置顶 + 严格时间倒序 + 节点序号倒序」排序。
 */
export function sortApprovalHistory(
  list: readonly ApprovalHistoryItem[],
): ApprovalHistoryItem[] {
  return [...list].sort((a, b) => {
    const aPending = a.status === 'pending' ? 1 : 0;
    const bPending = b.status === 'pending' ? 1 : 0;
    if (bPending !== aPending) return bPending - aPending;
    const aMs = a.timeMs || parseTimestampMs(a.time);
    const bMs = b.timeMs || parseTimestampMs(b.time);
    if (bMs !== aMs) return bMs - aMs;
    return (b.ordinal ?? 0) - (a.ordinal ?? 0);
  });
}

function normalizeItems(raw: unknown): ApprovalHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ApprovalHistoryItem[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const r = raw[i];
    if (!isRecord(r)) continue;
    const statusRaw = String(r.status ?? 'pending');
    const status: ApprovalHistoryItem['status'] =
      statusRaw === 'done' ||
      statusRaw === 'denied' ||
      statusRaw === 'recalled' ||
      statusRaw === 'pending'
        ? statusRaw
        : 'pending';
    const time = (r.time as string | number | null | undefined) ?? null;
    const timeMs = typeof r.timeMs === 'number' && r.timeMs > 0 ? r.timeMs : parseTimestampMs(time);

    items.push({
      id: typeof r.id === 'string' && r.id ? r.id : `approval-${i}`,
      taskId: typeof r.taskId === 'string' ? r.taskId : undefined,
      nodeName: typeof r.nodeName === 'string' && r.nodeName ? r.nodeName : '审批节点',
      actorId: typeof r.actorId === 'string' ? r.actorId : undefined,
      actorName: typeof r.actorName === 'string' && r.actorName ? r.actorName : '系统/流程引擎',
      agentName: typeof r.agentName === 'string' && r.agentName ? r.agentName : undefined,
      actionValue: typeof r.actionValue === 'string' ? r.actionValue : undefined,
      actionName: typeof r.actionName === 'string' && r.actionName ? r.actionName : '处理',
      status,
      time,
      timeMs,
      ordinal: typeof r.ordinal === 'number' ? r.ordinal : 0,
      comment: typeof r.comment === 'string' ? r.comment : undefined,
      isAutoAction: r.isAutoAction === true,
    });
  }
  return sortApprovalHistory(items);
}

export function useApprovalHistory({
  objectType,
  objectId,
  fnName = 'erpApprovalHistory',
  initialData,
  enabled = true,
  refreshKey,
  sdk,
}: UseApprovalHistoryOptions) {
  const [items, setItems] = useState<ApprovalHistoryItem[]>(() =>
    initialData ? sortApprovalHistory(initialData) : [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const seqRef = useRef(0);
  const hasInitialRef = useRef(Boolean(initialData));

  useEffect(() => {
    if (initialData) {
      hasInitialRef.current = true;
      setItems(sortApprovalHistory(initialData));
    }
  }, [initialData]);

  const reload = useCallback(async () => {
    if (!objectType || !objectId) {
      setItems([]);
      return;
    }
    const seq = ++seqRef.current;
    const resolvedSdk = sdk ?? getExtAppSdk();
    setLoading(true);
    setError(null);

    try {
      const res = await resolvedSdk.fn.invoke<Record<string, unknown>>(
        fnName,
        { objectType, objectId },
        { signal: resolvedSdk.lifecycle.signal },
      );
      if (seq !== seqRef.current) return;
      if (!res.ok) {
        throw res.error ?? new Error('获取审批历史失败');
      }
      const data = res.data;
      if (isRecord(data) && data.success === false) {
        throw data;
      }
      const rawList = isRecord(data)
        ? (data.items ?? data.approvalTimeline ?? [])
        : Array.isArray(data)
          ? data
          : [];
      setItems(normalizeItems(rawList));
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(err);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [objectType, objectId, fnName, sdk]);

  useEffect(() => {
    if (!enabled) return;
    // 如果传入了 initialData 且未触发外部 refreshKey，跳过首屏重复拉取
    if (hasInitialRef.current && refreshKey === undefined) {
      hasInitialRef.current = false;
      return;
    }
    void reload();
  }, [enabled, reload, refreshKey]);

  const pendingCount = useMemo(
    () => items.filter((item) => item.status === 'pending').length,
    [items],
  );

  return {
    items,
    count: items.length,
    pendingCount,
    loading,
    error,
    reload,
  };
}
