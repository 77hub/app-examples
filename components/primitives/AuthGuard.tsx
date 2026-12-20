import React, { useEffect, useState } from 'react';
import { getExtAppSdk, type ExtAppSdk } from '@77hub/app-sdk';

export interface UseAuthCheckOptions {
  resourceId: string;
  actionId: string;
  orgId?: string | string[];
  ignoreSuperUser?: boolean;
  /** 可选，不传时自动调用 getExtAppSdk() */
  sdk?: ExtAppSdk;
  /** 设为 false 可暂缓权限请求，默认 true */
  enabled?: boolean;
}

export interface UseAuthCheckResult {
  allowed: boolean;
  loading: boolean;
  error: unknown;
}

export function useAuthCheck({
  resourceId,
  actionId,
  orgId,
  ignoreSuperUser,
  sdk,
  enabled = true,
}: UseAuthCheckOptions): UseAuthCheckResult {
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<unknown>(null);

  const orgKey = Array.isArray(orgId) ? orgId.join(',') : (orgId ?? '');

  useEffect(() => {
    if (!enabled || !resourceId || !actionId) {
      setAllowed(false);
      setLoading(false);
      return;
    }

    let active = true;
    const resolvedSdk = sdk ?? getExtAppSdk();
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    resolvedSdk.auth
      .check(resourceId, actionId, {
        ...(orgId !== undefined ? { orgId } : {}),
        ...(ignoreSuperUser !== undefined ? { ignoreSuperUser } : {}),
        signal: controller.signal,
      })
      .then((ok) => {
        if (!active) return;
        setAllowed(Boolean(ok));
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setAllowed(false);
        setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
    // orgKey 稳定表达 orgId 变化，避免调用方传内联数组触发死循环
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resourceId, actionId, orgKey, ignoreSuperUser, sdk, enabled]);

  return { allowed, loading, error };
}

export interface AuthGuardProps {
  resourceId: string;
  actionId: string;
  orgId?: string | string[];
  ignoreSuperUser?: boolean;
  sdk?: ExtAppSdk;
  /** 无权限时的降级展示，默认不渲染 */
  fallback?: React.ReactNode;
  /** 鉴权进行中的占位，默认不渲染 */
  loadingFallback?: React.ReactNode;
  children: React.ReactNode | ((allowed: boolean) => React.ReactNode);
}

export const AuthGuard: React.FC<AuthGuardProps> = ({
  resourceId,
  actionId,
  orgId,
  ignoreSuperUser,
  sdk,
  fallback = null,
  loadingFallback = null,
  children,
}) => {
  const { allowed, loading } = useAuthCheck({
    resourceId,
    actionId,
    orgId,
    ignoreSuperUser,
    sdk,
  });

  if (loading) return <>{loadingFallback}</>;

  if (typeof children === 'function') {
    return <>{children(allowed)}</>;
  }

  return <>{allowed ? children : fallback}</>;
};
