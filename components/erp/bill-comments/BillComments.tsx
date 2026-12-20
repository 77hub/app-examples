import React, { useEffect, useState } from 'react';
import {
  CornerDownRight,
  Loader2,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  X,
} from 'lucide-react';
import { ErrorBanner, formatDateTime } from '../../primitives';
import type { BillCommentItem, BillCommentsProps } from './types';
import { useBillComments } from './useBillComments';

export const BillComments: React.FC<BillCommentsProps> = ({
  objectType,
  objectId,
  fnName = 'erpComments',
  readonly = false,
  maxLength = 500,
  initialData,
  refreshKey,
  onCountChange,
  showHeader = true,
  placeholder = '输入评论内容，支持 Ctrl/Cmd + Enter 快捷发送...',
  emptyText = '暂无单据评论',
  className = '',
  sdk,
}) => {
  const {
    items,
    count,
    loading,
    submitting,
    error,
    submitError,
    clearSubmitError,
    reload,
    postComment,
  } = useBillComments({
    objectType,
    objectId,
    fnName,
    initialData,
    refreshKey,
    sdk,
  });

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<BillCommentItem | null>(null);

  useEffect(() => {
    onCountChange?.(count);
  }, [count, onCountChange]);

  const trimmedLen = draft.trim().length;
  const overLimit = draft.length > maxLength;
  const canSubmit = !readonly && !submitting && trimmedLen > 0 && !overLimit;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const ok = await postComment(draft, replyTo);
    // 仅提交成功后清空输入框；失败时严格保留用户输入内容
    if (ok) {
      setDraft('');
      setReplyTo(null);
    }
  };

  return (
    <div className={`space-y-3 ${className}`.trim()} data-section="bill-comments">
      {showHeader && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MessageSquare className="h-3.5 w-3.5 text-primary" />
            <span>单据评论（{count}）</span>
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

      {/* 评论发表框 */}
      {!readonly && (
        <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
          {replyTo && (
            <div className="flex items-center justify-between gap-2 rounded bg-background px-2.5 py-1.5 text-[11px] text-muted-foreground">
              <div className="flex min-w-0 items-center gap-1.5">
                <CornerDownRight className="h-3 w-3 shrink-0 text-primary" />
                <span className="shrink-0 font-medium text-foreground">
                  回复 {replyTo.authorName}：
                </span>
                <span className="truncate">{replyTo.content}</span>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="取消回复"
                className="rounded p-0.5 hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          <textarea
            rows={2}
            value={draft}
            disabled={submitting}
            onChange={(e) => {
              setDraft(e.target.value);
              if (submitError) clearSubmitError();
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={placeholder}
            className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60"
          />

          {Boolean(submitError) && (
            <ErrorBanner
              error={submitError}
              title="发表评论失败（已为您保留输入内容）"
              onDismiss={clearSubmitError}
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] tabular-nums ${
                overLimit ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
              }`}
            >
              {draft.length} / {maxLength}
            </span>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void handleSubmit()}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>发表评论</span>
            </button>
          </div>
        </div>
      )}

      {/* 列表加载异常 */}
      {Boolean(error) && (
        <ErrorBanner error={error} title="加载评论失败" onRetry={() => void reload()} />
      )}

      {/* 评论列表 */}
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>正在加载评论...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-xs text-muted-foreground">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{item.authorName}</span>
                  <span className="tabular-nums text-[11px] text-muted-foreground">
                    {formatDateTime(item.createdTime)}
                  </span>
                </div>
                {!readonly && (
                  <button
                    type="button"
                    onClick={() => setReplyTo(item)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Reply className="h-3 w-3" />
                    <span>回复</span>
                  </button>
                )}
              </div>

              {item.replyToId && (
                <div className="mt-1.5 rounded border-l-2 border-primary/40 bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">
                    @{item.replyToAuthorName || '原评论'}：
                  </span>
                  <span>{item.replyToContent || '（原评论）'}</span>
                </div>
              )}

              <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
                {item.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
