import React, { useState } from 'react';
import { isExtAppSdkError } from '@77hub/app-sdk';
import { AlertCircle, Check, Copy, RefreshCw, X } from 'lucide-react';

export interface ErrorDiagnosticItem {
  code?: string;
  fieldPath?: string;
  message: string;
  suggestedFix?: string;
}

export interface ErrorBannerProps {
  /** 支持 ExtAppSdkError、普通 Error、服务端错误对象或字符串 */
  error: unknown;
  /** 可选自定义标题 */
  title?: string;
  /** 显式传入诊断条目（未传时会自动从 error.details.diagnostics / problems 解析） */
  diagnostics?: readonly ErrorDiagnosticItem[];
  /** 重试回调，提供时展示重试按钮 */
  onRetry?: () => void;
  retryLabel?: string;
  /** 关闭回调，提供时展示关闭按钮 */
  onDismiss?: () => void;
  className?: string;
}

interface NormalizedError {
  code?: string;
  message: string;
  traceId?: string;
  diagnostics: ErrorDiagnosticItem[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseDiagnosticsFromDetails(details: unknown): ErrorDiagnosticItem[] {
  const rawList: unknown[] = [];
  if (Array.isArray(details)) {
    rawList.push(...details);
  } else if (isRecord(details)) {
    if (Array.isArray(details.diagnostics)) rawList.push(...details.diagnostics);
    else if (Array.isArray(details.problems)) rawList.push(...details.problems);
  }

  const out: ErrorDiagnosticItem[] = [];
  for (const item of rawList) {
    if (typeof item === 'string' && item.trim()) {
      out.push({ message: item.trim() });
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
      undefined;
    const fieldPath =
      (typeof item.fieldPath === 'string' && item.fieldPath.trim()) ||
      (typeof item.path === 'string' && item.path.trim()) ||
      undefined;
    const suggestedFix =
      typeof item.suggestedFix === 'string' && item.suggestedFix.trim()
        ? item.suggestedFix.trim()
        : undefined;
    out.push({ code, fieldPath, message, suggestedFix });
  }
  return out;
}

export function normalizeSdkError(
  error: unknown,
  explicitDiagnostics?: readonly ErrorDiagnosticItem[],
): NormalizedError {
  let code: string | undefined;
  let message = '请求处理失败，请稍后重试';
  let traceId: string | undefined;
  let details: unknown;

  if (typeof error === 'string' && error.trim()) {
    message = error.trim();
  } else if (isExtAppSdkError(error)) {
    code = error.code;
    message = error.message || message;
    traceId = error.traceId;
    details = error.details;
  } else if (error instanceof Error) {
    message = error.message || message;
    const anyErr = error as unknown as Record<string, unknown>;
    if (typeof anyErr.code === 'string') code = anyErr.code;
    if (typeof anyErr.traceId === 'string') traceId = anyErr.traceId;
    details = anyErr.details;
  } else if (isRecord(error)) {
    if (typeof error.code === 'string') code = error.code;
    else if (typeof error.errorCode === 'string') code = error.errorCode;
    if (typeof error.message === 'string' && error.message.trim()) {
      message = error.message.trim();
    }
    if (typeof error.traceId === 'string') traceId = error.traceId;
    details = error.details;
  }

  const diagnostics =
    explicitDiagnostics && explicitDiagnostics.length > 0
      ? [...explicitDiagnostics]
      : parseDiagnosticsFromDetails(details);

  return { code, message, traceId, diagnostics };
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  error,
  title,
  diagnostics,
  onRetry,
  retryLabel = '重试',
  onDismiss,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  if (!error) return null;

  const info = normalizeSdkError(error, diagnostics);

  const handleCopyTrace = async () => {
    if (!info.traceId) return;
    try {
      await navigator.clipboard?.writeText(info.traceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 沙箱剪贴板受限时静默降级
    }
  };

  return (
    <div
      role="alert"
      className={`rounded-lg border border-rose-500/30 bg-rose-500/5 px-3.5 py-3 text-sm text-foreground ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {title && (
              <span className="font-medium text-rose-700 dark:text-rose-300">{title}</span>
            )}
            {info.code && (
              <code className="rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-rose-700 dark:text-rose-300">
                {info.code}
              </code>
            )}
          </div>
          <p className="break-words text-xs leading-relaxed text-foreground/90">{info.message}</p>

          {info.diagnostics.length > 0 && (
            <ul className="mt-1.5 space-y-1 rounded-md border border-rose-500/20 bg-background/70 p-2 text-xs">
              {info.diagnostics.map((item, idx) => (
                <li key={`${item.code ?? 'diag'}-${idx}`} className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.code && (
                      <span className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {item.code}
                      </span>
                    )}
                    {item.fieldPath && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.fieldPath}
                      </span>
                    )}
                    <span className="text-foreground">{item.message}</span>
                  </div>
                  {item.suggestedFix && (
                    <span className="text-[11px] text-muted-foreground">
                      建议：{item.suggestedFix}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {info.traceId && (
            <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
              <span>TraceId:</span>
              <code className="select-all font-mono">{info.traceId}</code>
              <button
                type="button"
                onClick={() => void handleCopyTrace()}
                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
                title="复制 TraceId"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{retryLabel}</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="关闭错误提示"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
