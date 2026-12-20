import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  File,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ErrorBanner,
  Modal,
  formatDateTime,
  formatFileSize,
} from '../../primitives';
import type { BillAttachmentItem, BillAttachmentsProps } from './types';
import {
  getAttachmentExt,
  isImageAttachment,
  isPdfAttachment,
  useBillAttachments,
} from './useBillAttachments';

interface ImagePreviewState {
  name: string;
  blobUrl: string;
  revoke: () => void;
}

interface SignedUrlPreviewState {
  name: string;
  url: string;
  expiresAt?: string;
}

export const BillAttachments: React.FC<BillAttachmentsProps> = ({
  objectType,
  objectId,
  fnName = 'erpAttachments',
  readonly = false,
  accept,
  maxSizeMb = 20,
  allowDelete = false,
  initialData,
  refreshKey,
  onCountChange,
  showHeader = true,
  emptyText = '当前单据暂无附件',
  className = '',
  sdk,
}) => {
  const {
    items,
    count,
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
  } = useBillAttachments({
    objectType,
    objectId,
    fnName,
    initialData,
    refreshKey,
    maxSizeMb,
    sdk,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imgPreview, setImgPreview] = useState<ImagePreviewState | null>(null);
  const [urlPreview, setUrlPreview] = useState<SignedUrlPreviewState | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    onCountChange?.(count);
  }, [count, onCountChange]);

  // 组件卸载或切换预览图片时必须释放 ObjectURL
  useEffect(() => {
    return () => {
      imgPreview?.revoke();
    };
  }, [imgPreview]);

  const closeImagePreview = () => {
    if (imgPreview) {
      imgPreview.revoke();
      setImgPreview(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadAndBind(file);
  };

  const handlePreview = async (att: BillAttachmentItem) => {
    if (isImageAttachment(att)) {
      const blob = await getImageBlobPreview(att);
      if (!blob) return;
      if (imgPreview) imgPreview.revoke();
      setImgPreview({
        name: blob.fileName || att.name,
        blobUrl: blob.blobUrl,
        revoke: blob.revoke,
      });
      return;
    }

    // PDF 及其他文件通过 sdk.file.getUrls 获取临时签名链接
    const signed = await getSignedUrl(att);
    if (!signed) return;
    setCopiedUrl(false);
    setUrlPreview({
      name: signed.fileName || att.name,
      url: signed.url,
      expiresAt: signed.expiresAt,
    });
  };

  const handleCopySignedUrl = async () => {
    if (!urlPreview?.url) return;
    try {
      await navigator.clipboard?.writeText(urlPreview.url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // 忽略沙箱剪贴板限制
    }
  };

  return (
    <div className={`space-y-3 ${className}`.trim()} data-section="bill-attachments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showHeader ? (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Paperclip className="h-3.5 w-3.5 text-primary" />
            <span>单据附件（{count}）</span>
          </div>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {readonly ? '只读查看模式' : `单文件上限 ${effectiveMaxMb} MB`}
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void reload()}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>

          {!readonly && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={accept}
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{uploading ? '上传中...' : '上传附件'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {Boolean(error) && (
        <ErrorBanner error={error} title="附件操作异常" onRetry={() => void reload()} />
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>正在加载附件...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-xs text-muted-foreground">
          {emptyText}
          {!readonly ? '，可点击右上角上传图片、PDF 或业务单据扫描件' : ''}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((att) => {
            const img = isImageAttachment(att);
            const pdf = isPdfAttachment(att);
            const ext = getAttachmentExt(att).toUpperCase();
            const isBusy = busyId === att.id;

            return (
              <div
                key={att.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                      img
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : pdf
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {img ? (
                      <FileImage className="h-4 w-4" />
                    ) : pdf ? (
                      <FileText className="h-4 w-4" />
                    ) : (
                      <File className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="truncate text-xs font-medium text-foreground"
                        title={att.name}
                      >
                        {att.name}
                      </span>
                      {ext && (
                        <span className="shrink-0 rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {ext}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="tabular-nums">{formatFileSize(att.size)}</span>
                      {att.uploadUserName && <span>· {att.uploadUserName}</span>}
                      {att.uploadTime && <span>· {formatDateTime(att.uploadTime)}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handlePreview(att)}
                    title={img ? '安全预览图片' : '获取临时签名预览链接'}
                    className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    <span>{img ? '预览' : '签名链接'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void downloadAttachment(att)}
                    title="下载附件"
                    className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    <Download className="h-3 w-3" />
                    <span>下载</span>
                  </button>

                  {!readonly && allowDelete && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void deleteAttachment(att)}
                      title="删除附件"
                      aria-label={`删除 ${att.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-background text-muted-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 图片 Blob 安全预览弹窗 */}
      <Modal
        open={Boolean(imgPreview)}
        onClose={closeImagePreview}
        title={imgPreview?.name || '图片预览'}
        size="lg"
      >
        <div className="flex max-h-[68vh] items-center justify-center overflow-auto rounded-md bg-muted/30 p-3">
          {imgPreview && (
            <img
              src={imgPreview.blobUrl}
              alt={imgPreview.name}
              className="max-h-[62vh] max-w-full rounded border border-border object-contain"
            />
          )}
        </div>
      </Modal>

      {/* PDF / 通用文件临时签名链接弹窗 */}
      <Modal
        open={Boolean(urlPreview)}
        onClose={() => setUrlPreview(null)}
        title={urlPreview?.name || '临时签名访问链接'}
        description={
          urlPreview?.expiresAt
            ? `临时签名链接有效期至：${formatDateTime(urlPreview.expiresAt)}`
            : '临时签名链接仅短时间有效，请勿长期保存'
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => void handleCopySignedUrl()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedUrl ? '已复制' : '复制链接'}</span>
            </button>
            {urlPreview?.url && (
              <a
                href={urlPreview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>新窗口打开</span>
              </a>
            )}
          </>
        }
      >
        <div className="rounded-md border border-border bg-muted/30 p-2.5 font-mono text-[11px] break-all text-muted-foreground">
          {urlPreview?.url}
        </div>
      </Modal>
    </div>
  );
};
