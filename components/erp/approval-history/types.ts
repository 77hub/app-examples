import type { ExtAppSdk } from '@77hub/app-sdk';

export type ApprovalNodeStatus = 'pending' | 'done' | 'denied' | 'recalled';

export interface ApprovalHistoryItem {
  id: string;
  taskId?: string;
  nodeName: string;
  actorId?: string;
  actorName: string;
  agentName?: string;
  actionValue?: string;
  actionName: string;
  status: ApprovalNodeStatus;
  time?: string | number | null;
  timeMs: number;
  ordinal?: number;
  comment?: string;
  isAutoAction?: boolean;
}

export interface UseApprovalHistoryOptions {
  objectType: string;
  objectId: string;
  /** 配套服务端函数名，默认 'erpApprovalHistory' */
  fnName?: string;
  /** 若外层已一并查回审批历史，可透传首屏初始数据避免重复请求 */
  initialData?: readonly ApprovalHistoryItem[];
  /** 是否自动发起请求，默认 true（Link 形态在打开前传 false 延迟加载） */
  enabled?: boolean;
  /** 外部变更该值时自动刷新 */
  refreshKey?: number | string;
  sdk?: ExtAppSdk;
}

export interface ApprovalHistoryProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  initialData?: readonly ApprovalHistoryItem[];
  refreshKey?: number | string;
  onCountChange?: (count: number) => void;
  /** 是否展示顶部标题与刷新栏（在 Link 弹窗中可设为 false 避免重复标题），默认 true */
  showHeader?: boolean;
  emptyText?: string;
  className?: string;
  sdk?: ExtAppSdk;
}

export interface ApprovalHistoryLinkProps {
  objectType: string;
  objectId: string;
  fnName?: string;
  initialData?: readonly ApprovalHistoryItem[];
  /** 触发按钮/链接文案，默认 '审批记录' */
  label?: string;
  /** 外部已知记录数（打开后会自动与最新返回同步） */
  count?: number;
  /** 弹窗形态，默认 'drawer' */
  variant?: 'modal' | 'drawer';
  className?: string;
  sdk?: ExtAppSdk;
}
