import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { ErrorBanner, formatDateTime } from '../../primitives';
import type { ApprovalHistoryProps, ApprovalNodeStatus } from './types';
import { useApprovalHistory } from './useApprovalHistory';

const STATUS_STYLE: Record<
  ApprovalNodeStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: '待审批',
    badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    dotClass: 'border-sky-500 bg-sky-500 text-white',
    Icon: Clock,
  },
  done: {
    label: '已通过',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    dotClass: 'border-emerald-500 bg-emerald-500 text-white',
    Icon: CheckCircle2,
  },
  denied: {
    label: '已驳回',
    badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    dotClass: 'border-rose-500 bg-rose-500 text-white',
    Icon: XCircle,
  },
  recalled: {
    label: '已反审/撤回',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    dotClass: 'border-amber-500 bg-amber-500 text-white',
    Icon: RotateCcw,
  },
};

export const ApprovalHistory: React.FC<ApprovalHistoryProps> = ({
  objectType,
  objectId,
  fnName = 'erpApprovalHistory',
  initialData,
  refreshKey,
  onCountChange,
  showHeader = true,
  emptyText = '暂无审批流转记录',
  className = '',
  sdk,
}) => {
  const { items, count, pendingCount, loading, error, reload } = useApprovalHistory({
    objectType,
    objectId,
    fnName,
    initialData,
    refreshKey,
    sdk,
  });

  useEffect(() => {
    onCountChange?.(count);
  }, [count, onCountChange]);

  return (
    <div className={`space-y-3 ${className}`.trim()} data-section="approval-history">
      {showHeader && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <History className="h-3.5 w-3.5 text-primary" />
            <span>审批记录（{count}）</span>
            {pendingCount > 0 && (
              <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                {pendingCount} 待办
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void reload()}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
        </div>
      )}

      {Boolean(error) && (
        <ErrorBanner error={error} title="加载审批记录失败" onRetry={() => void reload()} />
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>正在加载审批记录...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-xs text-muted-foreground">
          {emptyText}
        </div>
      ) : (
        <ol className="relative ml-2.5 space-y-3 border-l border-border pl-5">
          {items.map((item) => {
            const style = STATUS_STYLE[item.status] ?? STATUS_STYLE.pending;
            const Icon = style.Icon;
            const timeText = item.timeMs ? formatDateTime(item.timeMs) : formatDateTime(item.time);

            return (
              <li key={item.id} className="relative">
                <span
                  className={`absolute -left-[29px] top-1 flex h-4 w-4 items-center justify-center rounded-full border ${style.dotClass}`}
                  aria-hidden="true"
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>

                <div
                  className={`rounded-lg border px-3 py-2.5 text-xs ${
                    item.status === 'pending'
                      ? 'border-sky-500/35 bg-sky-500/5'
                      : 'border-border bg-background'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">{item.nodeName}</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${style.badgeClass}`}
                      >
                        {item.actionName || style.label}
                      </span>
                      {item.isAutoAction && (
                        <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                          自动处理
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {timeText}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span>处理人：{item.actorName}</span>
                    {item.agentName && <span>（代理人：{item.agentName}）</span>}
                  </div>

                  {item.comment && (
                    <p className="mt-1.5 rounded bg-muted/40 px-2.5 py-1.5 text-xs leading-relaxed text-foreground/90">
                      {item.comment}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
