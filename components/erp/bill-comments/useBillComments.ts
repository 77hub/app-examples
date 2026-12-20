import { useCallback, useEffect, useRef, useState } from 'react';
import { getExtAppSdk } from '@77hub/app-sdk';
import type { BillCommentItem, UseBillCommentsOptions } from './types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeComments(raw: unknown): BillCommentItem[] {
  if (!Array.isArray(raw)) return [];
  const out: BillCommentItem[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw[i];
    if (!isRecord(c)) continue;
    out.push({
      id: typeof c.id === 'string' && c.id ? c.id : `comment-${i}`,
      content: typeof c.content === 'string' ? c.content : '',
      createdTime: (c.createdTime as string | number | null | undefined) ?? null,
      authorId: typeof c.authorId === 'string' ? c.authorId : undefined,
      authorName:
        typeof c.authorName === 'string' && c.authorName ? c.authorName : '未知用户',
      replyToId: typeof c.replyToId === 'string' && c.replyToId ? c.replyToId : undefined,
      replyToAuthorName:
        typeof c.replyToAuthorName === 'string' && c.replyToAuthorName
          ? c.replyToAuthorName
          : undefined,
      replyToContent:
        typeof c.replyToContent === 'string' && c.replyToContent
          ? c.replyToContent
          : undefined,
    });
  }
  return out;
}

export function useBillComments({
  objectType,
  objectId,
  fnName = 'erpComments',
  initialData,
  enabled = true,
  refreshKey,
  sdk,
}: UseBillCommentsOptions) {
  const [items, setItems] = useState<BillCommentItem[]>(() =>
    initialData ? [...initialData] : [],
  );
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const seqRef = useRef(0);
  const submittingRef = useRef(false);
  const hasInitialRef = useRef(Boolean(initialData));

  useEffect(() => {
    if (initialData) {
      hasInitialRef.current = true;
      setItems([...initialData]);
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
        { action: 'list', objectType, objectId },
        { signal: resolvedSdk.lifecycle.signal },
      );
      if (seq !== seqRef.current) return;
      if (!res.ok) throw res.error ?? new Error('获取评论列表失败');
      const data = res.data;
      if (isRecord(data) && data.success === false) throw data;
      const list = isRecord(data)
        ? (data.items ?? data.comments ?? [])
        : Array.isArray(data)
          ? data
          : [];
      setItems(normalizeComments(list));
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(err);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [objectType, objectId, fnName, sdk]);

  useEffect(() => {
    if (!enabled) return;
    if (hasInitialRef.current && refreshKey === undefined) {
      hasInitialRef.current = false;
      return;
    }
    void reload();
  }, [enabled, reload, refreshKey]);

  const postComment = useCallback(
    async (content: string, replyTo?: BillCommentItem | null): Promise<boolean> => {
      const trimmed = content.trim();
      if (!trimmed || submittingRef.current) return false;

      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      const resolvedSdk = sdk ?? getExtAppSdk();

      try {
        const res = await resolvedSdk.fn.invoke<Record<string, unknown>>(
          fnName,
          {
            action: 'create',
            objectType,
            objectId,
            content: trimmed,
            ...(replyTo?.id ? { replyToId: replyTo.id } : {}),
          },
          { signal: resolvedSdk.lifecycle.signal },
        );
        if (!res.ok) throw res.error ?? new Error('发表评论失败');
        const data = res.data;
        if (isRecord(data) && data.success === false) throw data;

        const createdObj = isRecord(data) && isRecord(data.item) ? data.item : data;
        if (isRecord(createdObj)) {
          const newItem: BillCommentItem = {
            id:
              typeof createdObj.id === 'string' && createdObj.id
                ? createdObj.id
                : `temp-${Date.now()}`,
            content:
              typeof createdObj.content === 'string' && createdObj.content
                ? createdObj.content
                : trimmed,
            createdTime:
              (createdObj.createdTime as string | number | null | undefined) ??
              new Date().toISOString(),
            authorId:
              typeof createdObj.authorId === 'string' ? createdObj.authorId : undefined,
            authorName:
              typeof createdObj.authorName === 'string' && createdObj.authorName
                ? createdObj.authorName
                : '当前用户',
            replyToId: replyTo?.id,
            replyToAuthorName: replyTo?.authorName,
            replyToContent: replyTo?.content,
          };
          setItems((prev) => [newItem, ...prev]);
        } else {
          await reload();
        }
        void resolvedSdk.ui.toast('success', '评论已发表');
        return true;
      } catch (err) {
        setSubmitError(err);
        return false;
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [sdk, fnName, objectType, objectId, reload],
  );

  return {
    items,
    count: items.length,
    loading,
    submitting,
    error,
    submitError,
    clearSubmitError: () => setSubmitError(null),
    reload,
    postComment,
  };
}
