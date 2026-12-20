import { useCallback, useEffect, useRef, useState } from 'react';
import { getExtAppSdk, type ExtAppFileUrlItem } from '@77hub/app-sdk';
import type { BillAttachmentItem, UseBillAttachmentsOptions } from './types';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg']);
const PDF_EXTS = new Set(['pdf']);
const PLATFORM_MAX_UPLOAD_MB = 20;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function getAttachmentExt(att: Pick<BillAttachmentItem, 'name' | 'ext'>): string {
  if (att.ext && att.ext.trim()) return att.ext.trim().toLowerCase().replace(/^\./, '');
  const idx = att.name.lastIndexOf('.');
  return idx > 0 ? att.name.slice(idx + 1).toLowerCase() : '';
}

export function isImageAttachment(att: Pick<BillAttachmentItem, 'name' | 'ext' | 'type'>): boolean {
  if (att.type && att.type.toLowerCase().startsWith('image/')) return true;
  return IMAGE_EXTS.has(getAttachmentExt(att));
}

export function isPdfAttachment(att: Pick<BillAttachmentItem, 'name' | 'ext' | 'type'>): boolean {
  if (att.type && att.type.toLowerCase() === 'application/pdf') return true;
  return PDF_EXTS.has(getAttachmentExt(att));
}

function normalizeAttachments(raw: unknown): BillAttachmentItem[] {
  if (!Array.isArray(raw)) return [];
  const out: BillAttachmentItem[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    if (!isRecord(a)) continue;
    const sizeNum = typeof a.size === 'number' ? a.size : Number(a.size ?? 0);
    out.push({
      id: typeof a.id === 'string' && a.id ? a.id : `att-${i}`,
      name: typeof a.name === 'string' && a.name ? a.name : '未命名附件',
      key: typeof a.key === 'string' ? a.key : undefined,
      size: Number.isFinite(sizeNum) && sizeNum >= 0 ? Math.trunc(sizeNum) : 0,
      ext: typeof a.ext === 'string' ? a.ext : undefined,
      type: typeof a.type === 'string' ? a.type : undefined,
      storageLocationId:
        typeof a.storageLocationId === 'string' ? a.storageLocationId : undefined,
      privateStorageId:
        typeof a.privateStorageId === 'string' ? a.privateStorageId : undefined,
      uploadUserName:
        typeof a.uploadUserName === 'string' ? a.uploadUserName : undefined,
      uploadTime: (a.uploadTime as string | number | null | undefined) ?? null,
    });
  }
  return out;
}

export function useBillAttachments({
  objectType,
  objectId,
  fnName = 'erpAttachments',
  initialData,
  enabled = true,
  refreshKey,
  maxSizeMb = PLATFORM_MAX_UPLOAD_MB,
  sdk,
}: UseBillAttachmentsOptions) {
  const effectiveMaxMb = Math.max(1, Math.min(PLATFORM_MAX_UPLOAD_MB, maxSizeMb));
  const [items, setItems] = useState<BillAttachmentItem[]>(() =>
    initialData ? [...initialData] : [],
  );
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const seqRef = useRef(0);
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
      if (!res.ok) throw res.error ?? new Error('获取附件列表失败');
      const data = res.data;
      if (isRecord(data) && data.success === false) throw data;
      const list = isRecord(data)
        ? (data.items ?? data.attachments ?? [])
        : Array.isArray(data)
          ? data
          : [];
      setItems(normalizeAttachments(list));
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

  const uploadAndBind = useCallback(
    async (file: File): Promise<boolean> => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      if (file.size > effectiveMaxMb * 1024 * 1024) {
        void resolvedSdk.ui.toast('warning', `单文件大小不能超过 ${effectiveMaxMb} MB`);
        return false;
      }

      setUploading(true);
      setError(null);
      try {
        // 1. 通过平台受控通道直传对象存储，获取上传句柄
        const handle = await resolvedSdk.file.upload(file, {
          fileName: file.name,
          contentType: file.type || undefined,
          signal: resolvedSdk.lifecycle.signal,
        });

        // 2. 通过服务端函数将句柄绑定为单据 Attachment 记录
        const res = await resolvedSdk.fn.invoke<Record<string, unknown>>(
          fnName,
          {
            action: 'bind',
            objectType,
            objectId,
            attachment: {
              key: handle.key,
              fileName: handle.fileName || file.name,
              size: handle.size ?? file.size,
              contentType: file.type || undefined,
              storageLocationId: handle.storageLocationId,
              privateStorageId: handle.privateStorageId,
            },
          },
          { signal: resolvedSdk.lifecycle.signal },
        );
        if (!res.ok) throw res.error ?? new Error('绑定附件到单据失败');
        const data = res.data;
        if (isRecord(data) && data.success === false) throw data;

        void resolvedSdk.ui.toast('success', `附件「${file.name}」已上传并绑定`);
        await reload();
        return true;
      } catch (err) {
        setError(err);
        return false;
      } finally {
        setUploading(false);
      }
    },
    [sdk, effectiveMaxMb, fnName, objectType, objectId, reload],
  );

  const getSignedUrl = useCallback(
    async (att: BillAttachmentItem): Promise<ExtAppFileUrlItem | null> => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      setBusyId(att.id);
      try {
        const urlMap = await resolvedSdk.file.getUrls([att.id], {
          signal: resolvedSdk.lifecycle.signal,
        });
        const item = urlMap[att.id];
        if (!item?.url) {
          throw new Error('未获取到有效的临时签名访问地址');
        }
        return item;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '获取临时预览地址失败';
        void resolvedSdk.ui.toast('error', msg);
        return null;
      } finally {
        setBusyId(null);
      }
    },
    [sdk],
  );

  const getImageBlobPreview = useCallback(
    async (att: BillAttachmentItem) => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      setBusyId(att.id);
      try {
        // 沙箱 CSP 仅允许 img-src data: blob:，图片内嵌预览必须经由 getBlobUrl
        return await resolvedSdk.file.getBlobUrl(att.id, {
          signal: resolvedSdk.lifecycle.signal,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '预览图片失败';
        void resolvedSdk.ui.toast('error', msg);
        return null;
      } finally {
        setBusyId(null);
      }
    },
    [sdk],
  );

  const downloadAttachment = useCallback(
    async (att: BillAttachmentItem) => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      setBusyId(att.id);
      try {
        await resolvedSdk.file.download(att.id, { fileName: att.name });
        void resolvedSdk.ui.toast('success', `已开始下载「${att.name}」`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '下载附件失败';
        void resolvedSdk.ui.toast('error', msg);
      } finally {
        setBusyId(null);
      }
    },
    [sdk],
  );

  const deleteAttachment = useCallback(
    async (att: BillAttachmentItem): Promise<boolean> => {
      const resolvedSdk = sdk ?? getExtAppSdk();
      const ok = await resolvedSdk.ui.confirm({
        title: '删除附件',
        message: `确定删除附件「${att.name}」吗？`,
        confirmText: '确认删除',
        warning: true,
      });
      if (!ok) return false;

      setBusyId(att.id);
      try {
        const res = await resolvedSdk.fn.invoke<Record<string, unknown>>(
          fnName,
          { action: 'delete', objectType, objectId, attachmentId: att.id },
          { signal: resolvedSdk.lifecycle.signal },
        );
        if (!res.ok) throw res.error ?? new Error('删除附件失败');
        const data = res.data;
        if (isRecord(data) && data.success === false) throw data;

        setItems((prev) => prev.filter((item) => item.id !== att.id));
        void resolvedSdk.ui.toast('success', '附件已删除');
        return true;
      } catch (err) {
        setError(err);
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [sdk, fnName, objectType, objectId],
  );

  return {
    items,
    count: items.length,
    loading,
    uploading,
    busyId,
    error,
    maxSizeMb: effectiveMaxMb,
    reload,
    uploadAndBind,
    getSignedUrl,
    getImageBlobPreview,
    downloadAttachment,
    deleteAttachment,
  };
}
