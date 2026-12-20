import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getExtAppSdk,
  type ExtAppActionBackNode,
  type ExtAppActionExecuteParams,
  type ExtAppActionExecuteResult,
  type ExtAppActionItem,
  type ExtAppActionListResult,
  type ExtAppSdk,
} from '@77hub/app-sdk';
import type { BillActionWarningDiagnostic } from './types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function extractActionErrorCode(err: unknown): string {
  if (isRecord(err) && typeof err.code === 'string') return err.code;
  return '';
}

export function extractActionErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (isRecord(err) && typeof err.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

export function extractWarningDiagnostics(err: unknown): BillActionWarningDiagnostic[] {
  const rawList: unknown[] = [];
  if (isRecord(err)) {
    const details = err.details;
    if (Array.isArray(details)) {
      rawList.push(...details);
    } else if (isRecord(details)) {
      if (Array.isArray(details.diagnostics)) rawList.push(...details.diagnostics);
      else if (Array.isArray(details.problems)) rawList.push(...details.problems);
    }
  }

  const parsed: BillActionWarningDiagnostic[] = [];
  for (const item of rawList) {
    if (typeof item === 'string' && item.trim()) {
      parsed.push({ code: 'BUSINESS_WARNING', message: item.trim() });
      continue;
    }
    if (!isRecord(item)) continue;
    const message =
      (typeof item.message === 'string' && item.message.trim()) ||
      (typeof item.reason === 'string' && item.reason.trim()) ||
      '';
    if (!message) continue;
    const code =
      (typeof item.code === 'string' && item.code.trim()) ||
      (typeof item.ruleRef === 'string' && item.ruleRef.trim()) ||
      'BUSINESS_WARNING';
    const path =
      (typeof item.path === 'string' && item.path.trim()) ||
      (typeof item.fieldPath === 'string' && item.fieldPath.trim()) ||
      undefined;
    const suggestedFix =
      typeof item.suggestedFix === 'string' && item.suggestedFix.trim()
        ? item.suggestedFix.trim()
        : undefined;
    parsed.push({ code, path, message, suggestedFix });
  }

  if (parsed.length === 0) {
    parsed.push({
      code: 'BUSINESS_WARNING',
      message: extractActionErrorMessage(err, '存在业务预警，确认后可继续执行'),
    });
  }
  return parsed;
}

export function resolveBackNodeKey(node: ExtAppActionBackNode): string {
  return (
    node.targetNode ||
    node.nodeId ||
    node.bpmnNodeId ||
    node.id ||
    node.taskId ||
    ''
  ).trim();
}

export function resolveBackNodeLabel(node: ExtAppActionBackNode): string {
  return (node.nodeName || node.name || resolveBackNodeKey(node) || '未命名节点').trim();
}

export function isCommentRequiredForAction(action: ExtAppActionItem): boolean {
  const policy = action.workflowPolicy;
  if (policy?.approvalCommentsRequired === true) {
    if (
      Array.isArray(policy.requiredApproveActionIds) &&
      policy.requiredApproveActionIds.length > 0
    ) {
      return policy.requiredApproveActionIds.includes(action.actionId);
    }
    return true;
  }
  return action.actionId === 'bill.reject' || action.actionId === 'bill.return';
}

export function shouldOpenInputModal(action: ExtAppActionItem): boolean {
  if (
    action.actionId === 'bill.approve' ||
    action.actionId === 'bill.reject' ||
    action.actionId === 'bill.return' ||
    action.actionId === 'bill.unapprove' ||
    action.actionId === 'bill.recall' ||
    action.actionId === 'bill.revoke-approval'
  ) {
    return true;
  }
  if (isCommentRequiredForAction(action)) return true;
  if (action.optionalBackNodes && action.optionalBackNodes.length > 0) return true;
  return false;
}

export interface UseBillActionsOptions {
  objectType: string;
  objectId: string;
  dataVersion?: number;
  refreshKey?: number | string;
  onActionsLoaded?: (result: ExtAppActionListResult) => void;
  sdk?: ExtAppSdk;
}

export function useBillActions({
  objectType,
  objectId,
  dataVersion,
  refreshKey,
  onActionsLoaded,
  sdk,
}: UseBillActionsOptions) {
  const [actionList, setActionList] = useState<ExtAppActionListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const seqRef = useRef(0);
  const onLoadedRef = useRef(onActionsLoaded);
  onLoadedRef.current = onActionsLoaded;

  const reload = useCallback(async () => {
    if (!objectType || !objectId) {
      setActionList(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    const seq = ++seqRef.current;
    const resolvedSdk = sdk ?? getExtAppSdk();
    setLoading(true);
    setLoadError(null);

    try {
      const res = await resolvedSdk.action.list(objectType, objectId, {
        includeWorkflowPolicy: true,
        includeOptionalBackNodes: true,
        signal: resolvedSdk.lifecycle.signal,
      });
      if (seq !== seqRef.current) return;
      setActionList(res);
      onLoadedRef.current?.(res);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setLoadError(err);
      setActionList(null);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [objectType, objectId, sdk]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  const execute = useCallback(
    async (
      action: ExtAppActionItem,
      options?: {
        params?: ExtAppActionExecuteParams;
        ignoreWarning?: boolean;
        confirm?: boolean;
      },
    ): Promise<ExtAppActionExecuteResult> => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      const expectedDataVersion = actionList?.dataVersion ?? dataVersion;
      setExecutingActionId(action.actionId);

      try {
        // 切勿在 ignoreWarning 重试时复用旧 idempotencyKey；留空由 SDK 每次自动生成新键
        const res = await resolvedSdk.action.execute(objectType, objectId, action.actionId, {
          ...(options?.params ? { params: options.params } : {}),
          ...(expectedDataVersion !== undefined ? { expectedDataVersion } : {}),
          ...(options?.ignoreWarning ? { ignoreWarning: true } : {}),
          ...(options?.confirm !== undefined ? { confirm: options.confirm } : {}),
          signal: resolvedSdk.lifecycle.signal,
        });
        return res;
      } finally {
        setExecutingActionId(null);
      }
    },
    [sdk, objectType, objectId, actionList?.dataVersion, dataVersion],
  );

  return {
    actionList,
    actions: actionList?.actions ?? [],
    dataVersion: actionList?.dataVersion ?? dataVersion,
    loading,
    loadError,
    executingActionId,
    reload,
    execute,
  };
}
