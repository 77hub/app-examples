import type { ExtAppSdk } from '@77hub/app-sdk';

export interface BillAttachmentItem {
  id: string;
  name: string;
  key?: string;
  size: number;
  ext?: string;
  /** MIME 类型 */
  type?: string;
  storageLocationId?: string;
  privateStorageId?: string;
  uploadUserName?: string;
  uploadTime?: string | number | null;
}

export interface UseBillAttachmentsOptions {
  objectType: string;
  objectId: string;
  /** 配套服务端函数名，默认 'erpAttachments' */
  fnName?: string;
  initialData?: readonly BillAttachmentItem[];
  enabled?: boolean;
  refreshKey?: number | string;
  /** 单文件大小上限（MB），默认 20（受平台 20MB 硬上限约束） */
  maxSizeMb?: number;
  sdk?: ExtAppSdk;
}

export interface BillAttachmentsProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  readonly?: boolean;
  /** input[type="file"] accept 过滤，如 'image/*,.pdf,.xlsx' */
  accept?: string;
  /** 单文件大小上限（MB），默认 20，最高不超过 20 */
  maxSizeMb?: number;
  /** 非只读态是否允许删除附件，默认 false */
  allowDelete?: boolean;
  initialData?: readonly BillAttachmentItem[];
  refreshKey?: number | string;
  onCountChange?: (count: number) => void;
  showHeader?: boolean;
  emptyText?: string;
  className?: string;
  sdk?: ExtAppSdk;
}

export interface BillAttachmentsLinkProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  readonly?: boolean;
  accept?: string;
  maxSizeMb?: number;
  allowDelete?: boolean;
  initialData?: readonly BillAttachmentItem[];
  /** 触发按钮文案，默认 '附件' */
  label?: string;
  /** 外部初始附件数（上传/刷新后实时同步） */
  count?: number;
  /** 弹窗形态，默认 'modal' */
  variant?: 'modal' | 'drawer';
  onCountChange?: (count: number) => void;
  className?: string;
  sdk?: ExtAppSdk;
}
