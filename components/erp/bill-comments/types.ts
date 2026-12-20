import type { ExtAppSdk } from '@77hub/app-sdk';

export interface BillCommentItem {
  id: string;
  content: string;
  createdTime?: string | number | null;
  authorId?: string;
  authorName: string;
  replyToId?: string;
  replyToAuthorName?: string;
  replyToContent?: string;
}

export interface UseBillCommentsOptions {
  objectType: string;
  objectId: string;
  /** 配套服务端函数名，默认 'erpComments' */
  fnName?: string;
  initialData?: readonly BillCommentItem[];
  enabled?: boolean;
  refreshKey?: number | string;
  sdk?: ExtAppSdk;
}

export interface BillCommentsProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  readonly?: boolean;
  /** 单条评论最大字数，默认 500 */
  maxLength?: number;
  initialData?: readonly BillCommentItem[];
  refreshKey?: number | string;
  onCountChange?: (count: number) => void;
  showHeader?: boolean;
  placeholder?: string;
  emptyText?: string;
  className?: string;
  sdk?: ExtAppSdk;
}

export interface BillCommentsLinkProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  readonly?: boolean;
  maxLength?: number;
  initialData?: readonly BillCommentItem[];
  /** 触发按钮文案，默认 '评论' */
  label?: string;
  /** 外部初始评论数（发表或刷新后实时同步） */
  count?: number;
  /** 弹窗形态，默认 'modal' */
  variant?: 'modal' | 'drawer';
  onCountChange?: (count: number) => void;
  className?: string;
  sdk?: ExtAppSdk;
}
