import React, { useState } from 'react';
import {
  getExtAppSdk,
  type ExtAppActionExecuteParams,
  type ExtAppActionItem,
} from '@77hub/app-sdk';
import {
  AlertTriangle,
  Bell,
  Check,
  CornerUpLeft,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Undo2,
  XCircle,
} from 'lucide-react';
import { ErrorBanner, Modal } from '../../primitives';
import type { BillActionBarProps, PendingWarningState } from './types';
import {
  extractActionErrorCode,
  extractActionErrorMessage,
  extractWarningDiagnostics,
  isCommentRequiredForAction,
  resolveBackNodeKey,
  resolveBackNodeLabel,
  shouldOpenInputModal,
  useBillActions,
} from './useBillActions';

function getActionStyle(action: ExtAppActionItem): {
  buttonClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (action.actionId) {
    case 'bill.submit':
      return {
        buttonClass: 'bg-primary text-primary-foreground border-transparent hover:opacity-90',
        Icon: Send,
      };
    case 'bill.approve':
      return {
        buttonClass: 'bg-emerald-600 text-white border-transparent hover:bg-emerald-700',
        Icon: Check,
      };
    case 'bill.reject':
      return {
        buttonClass: 'bg-rose-600 text-white border-transparent hover:bg-rose-700',
        Icon: XCircle,
      };
    case 'bill.return':
      return {
        buttonClass:
          'border-amber-500/40 bg-background text-amber-700 hover:bg-amber-500/10 dark:text-amber-300',
        Icon: CornerUpLeft,
      };
    case 'bill.unapprove':
      return {
        buttonClass:
          'border-rose-500/40 bg-background text-rose-700 hover:bg-rose-500/10 dark:text-rose-300',
        Icon: Undo2,
      };
    case 'bill.recall':
    case 'bill.revoke-approval':
      return {
        buttonClass: 'border-border bg-background text-foreground hover:bg-muted',
        Icon: RotateCcw,
      };
    case 'bill.remind-approver':
      return {
        buttonClass: 'border-border bg-background text-foreground hover:bg-muted',
        Icon: Bell,
      };
    default:
      return {
        buttonClass: 'border-border bg-background text-foreground hover:bg-muted',
        Icon: Send,
      };
  }
}

function getInteractiveBlockLabel(reason: string): string {
  if (reason === 'ESIGN_REQUIRED') return '去原单签章审批';
  if (reason === 'AUTOGRAPH_REQUIRED') return '去原单签名审批';
  return '去原单处理';
}

export const BillActionBar: React.FC<BillActionBarProps> = ({
  objectType,
  objectId,
  dataVersion,
  refreshKey,
  onSuccess,
  onError,
  onActionsLoaded,
  compact = false,
  className = '',
  sdk,
}) => {
  const resolvedSdk = sdk ?? getExtAppSdk();
  const { actions, loading, loadError, executingActionId, reload, execute } = useBillActions({
    objectType,
    objectId,
    dataVersion,
    refreshKey,
    onActionsLoaded,
    sdk: resolvedSdk,
  });

  // 审批意见 / 退回节点弹窗状态
  const [dialogAction, setDialogAction] = useState<ExtAppActionItem | null>(null);
  const [reason, setReason] = useState('');
  const [targetNode, setTargetNode] = useState('');
  const [skipReapproval, setSkipReapproval] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  // PreDo BUSINESS_WARNING 二次确认弹窗状态
  const [warningState, setWarningState] = useState<PendingWarningState | null>(null);
  const [retryingWarning, setRetryingWarning] = useState(false);

  const runAction = async (
    action: ExtAppActionItem,
    params?: ExtAppActionExecuteParams,
    ignoreWarning = false,
  ) => {
    try {
      const result = await execute(action, {
        params,
        ignoreWarning,
        confirm: action.requiresConfirm ? true : undefined,
      });
      setDialogAction(null);
      setWarningState(null);
      void resolvedSdk.ui.toast('success', `${action.title}成功`);
      await reload();
      onSuccess?.(result, action);
    } catch (err) {
      const code = extractActionErrorCode(err);
      if (code === 'BUSINESS_WARNING' && !ignoreWarning) {
        setDialogAction(null);
        setWarningState({
          action,
          params,
          diagnostics: extractWarningDiagnostics(err),
        });
        return;
      }
      const msg = extractActionErrorMessage(err, `${action.title}失败`);
      void resolvedSdk.ui.toast('error', msg);
      onError?.(err, action);
    }
  };

  const handleActionClick = async (action: ExtAppActionItem) => {
    if (executingActionId) return;

    // 签章 / 手写签名阻断：引导跳转原单处理
    if (action.interactiveBlockReason) {
      try {
        await resolvedSdk.nav.openRecord(objectType, objectId, { mode: 'view' });
      } catch (err) {
        void resolvedSdk.ui.toast(
          'error',
          extractActionErrorMessage(err, '打开原单页面失败'),
        );
      }
      return;
    }

    if (shouldOpenInputModal(action)) {
      const nodes = action.optionalBackNodes ?? [];
      setDialogAction(action);
      setReason('');
      setTargetNode(nodes.length > 0 ? resolveBackNodeKey(nodes[0]) : '');
      setSkipReapproval(false);
      setDialogError(null);
      return;
    }

    if (action.requiresConfirm) {
      const confirmed = await resolvedSdk.ui.confirm({
        title: `确认${action.title}`,
        message: `确定要对当前单据执行「${action.title}」吗？`,
        confirmText: action.title,
        warning: action.effect === 'high_impact',
      });
      if (!confirmed) return;
    }

    await runAction(action);
  };

  const handleDialogConfirm = async () => {
    if (!dialogAction) return;
    const trimmedReason = reason.trim();
    const commentRequired = isCommentRequiredForAction(dialogAction);

    if (commentRequired && !trimmedReason) {
      setDialogError(`请填写${dialogAction.title}意见`);
      return;
    }
    const backNodes = dialogAction.optionalBackNodes ?? [];
    if (dialogAction.actionId === 'bill.return' && backNodes.length > 0 && !targetNode) {
      setDialogError('请选择退回目标节点');
      return;
    }

    setDialogError(null);
    const params: ExtAppActionExecuteParams = {
      ...(trimmedReason ? { reason: trimmedReason } : {}),
      ...(dialogAction.actionId === 'bill.return' && targetNode ? { targetNode } : {}),
      ...(dialogAction.actionId === 'bill.return' ? { skipReapproval } : {}),
    };

    await runAction(dialogAction, Object.keys(params).length > 0 ? params : undefined, false);
  };

  const handleConfirmWarningRetry = async () => {
    if (!warningState || retryingWarning) return;
    setRetryingWarning(true);
    try {
      // 以 ignoreWarning: true 重试，底层 execute 不复用任何旧 idempotencyKey
      await runAction(warningState.action, warningState.params, true);
    } finally {
      setRetryingWarning(false);
    }
  };

  if (loading && actions.length === 0) {
    return (
      <div className={`inline-flex items-center gap-1.5 text-xs text-muted-foreground ${className}`.trim()}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>加载可用操作...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <ErrorBanner
        error={loadError}
        title="加载审批动作失败"
        onRetry={() => void reload()}
        className={className}
      />
    );
  }

  const sizeClass = compact ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs';
  const backNodes = dialogAction?.optionalBackNodes ?? [];
  const commentRequired = dialogAction ? isCommentRequiredForAction(dialogAction) : false;

  return (
    <>
      <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
        {actions.length === 0 ? (
          <span className="text-xs text-muted-foreground">当前状态暂无可执行流程动作</span>
        ) : (
          actions.map((action) => {
            const isBusy = executingActionId === action.actionId;

            if (action.interactiveBlockReason) {
              const blockLabel = getInteractiveBlockLabel(action.interactiveBlockReason);
              return (
                <button
                  key={action.actionId}
                  type="button"
                  disabled={Boolean(executingActionId)}
                  onClick={() => void handleActionClick(action)}
                  title={`${action.title}需在标准单据页面完成交互验证`}
                  data-interactive-block={action.interactiveBlockReason}
                  className={`inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 font-medium text-amber-800 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300 ${sizeClass}`}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{blockLabel}</span>
                </button>
              );
            }

            const { buttonClass, Icon } = getActionStyle(action);
            return (
              <button
                key={action.actionId}
                type="button"
                disabled={Boolean(executingActionId)}
                onClick={() => void handleActionClick(action)}
                data-action-id={action.actionId}
                className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors disabled:opacity-50 ${buttonClass} ${sizeClass}`}
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
                <span>{action.title}</span>
              </button>
            );
          })
        )}

        <button
          type="button"
          disabled={loading || Boolean(executingActionId)}
          onClick={() => void reload()}
          title="刷新可用操作"
          aria-label="刷新可用操作"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* 审批意见 / 退回节点弹窗 */}
      <Modal
        open={Boolean(dialogAction)}
        onClose={() => {
          if (!executingActionId) setDialogAction(null);
        }}
        title={dialogAction ? `${dialogAction.title}` : ''}
        description={
          dialogAction?.actionId === 'bill.return'
            ? '选择退回目标节点并填写退回说明'
            : commentRequired
              ? '当前流程策略要求填写审批意见'
              : '可填写本次操作说明（选填）'
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              disabled={Boolean(executingActionId)}
              onClick={() => setDialogAction(null)}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="button"
              disabled={Boolean(executingActionId)}
              onClick={() => void handleDialogConfirm()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {executingActionId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>确认{dialogAction?.title}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {dialogAction?.actionId === 'bill.return' && backNodes.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">
                退回目标节点 <span className="text-rose-500">*</span>
              </label>
              <select
                value={targetNode}
                onChange={(e) => setTargetNode(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {backNodes.map((node, idx) => {
                  const key = resolveBackNodeKey(node) || `node-${idx}`;
                  return (
                    <option key={key} value={key}>
                      {resolveBackNodeLabel(node)}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {dialogAction?.actionId === 'bill.return' && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={skipReapproval}
                onChange={(e) => setSkipReapproval(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border"
              />
              <span>重新提交后跳过已审节点，直接返回当前审批节点</span>
            </label>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-foreground">
              <span>审批意见 / 原因</span>
              {commentRequired && <span className="ml-0.5 text-rose-500">*</span>}
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (dialogError) setDialogError(null);
              }}
              placeholder={commentRequired ? '请输入意见（必填）' : '请输入意见（选填）'}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="text-rose-600 dark:text-rose-400">{dialogError ?? ''}</span>
              <span className="tabular-nums">{reason.length} / 2000</span>
            </div>
          </div>
        </div>
      </Modal>

      {/* PreDo BUSINESS_WARNING 二次确认弹窗 */}
      <Modal
        open={Boolean(warningState)}
        onClose={() => {
          if (!retryingWarning) setWarningState(null);
        }}
        title={
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            <span>业务预警确认（{warningState?.action.title}）</span>
          </span>
        }
        description="系统检测到以下业务预警，请核对后决定是否忽略预警并继续执行。"
        size="md"
        footer={
          <>
            <button
              type="button"
              disabled={retryingWarning}
              onClick={() => setWarningState(null)}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              取消操作
            </button>
            <button
              type="button"
              disabled={retryingWarning}
              onClick={() => void handleConfirmWarningRetry()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-600 px-3.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {retryingWarning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>忽略预警并继续</span>
            </button>
          </>
        }
      >
        <ul className="space-y-2">
          {(warningState?.diagnostics ?? []).map((diag, idx) => (
            <li
              key={`${diag.code ?? 'warn'}-${idx}`}
              className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {diag.code && (
                  <code className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-800 dark:text-amber-200">
                    {diag.code}
                  </code>
                )}
                {diag.path && (
                  <span className="font-mono text-[11px] text-muted-foreground">{diag.path}</span>
                )}
              </div>
              <p className="mt-1 text-foreground">{diag.message}</p>
              {diag.suggestedFix && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  建议：{diag.suggestedFix}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
};
