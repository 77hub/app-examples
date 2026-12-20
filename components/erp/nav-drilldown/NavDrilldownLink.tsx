import React, { useState } from 'react';
import { getExtAppSdk } from '@77hub/app-sdk';
import { ArrowRight, ExternalLink, Loader2 } from 'lucide-react';
import { navigateDrilldown } from './helpers';
import type { NavDrilldownLinkProps } from './types';

export const NavDrilldownLink: React.FC<NavDrilldownLinkProps> = ({
  target,
  children,
  variant = 'link',
  showIcon = true,
  disabled = false,
  title,
  onNavigateSuccess,
  onNavigateError,
  className = '',
  sdk,
}) => {
  const [busy, setBusy] = useState(false);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (disabled || busy) return;
    const resolvedSdk = sdk ?? getExtAppSdk();
    setBusy(true);

    try {
      await navigateDrilldown(target, resolvedSdk);
      onNavigateSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '页面穿透跳转失败';
      void resolvedSdk.ui.toast('error', msg);
      onNavigateError?.(err);
    } finally {
      setBusy(false);
    }
  };

  const Icon = target.kind === 'page' ? ArrowRight : ExternalLink;

  const baseClass =
    variant === 'button'
      ? 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50'
      : 'inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:underline disabled:opacity-50';

  return (
    <button
      type="button"
      disabled={disabled || busy}
      title={title}
      onClick={(e) => void handleClick(e)}
      className={`${baseClass} ${className}`.trim()}
    >
      <span>{children}</span>
      {showIcon &&
        (busy ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
        ) : (
          <Icon className="h-3 w-3 shrink-0" />
        ))}
    </button>
  );
};
