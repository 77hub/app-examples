import type {
  ExtAppActionExecuteParams,
  ExtAppActionExecuteResult,
  ExtAppActionItem,
  ExtAppActionListResult,
  ExtAppSdk,
} from '@77hub/app-sdk';

export interface BillActionWarningDiagnostic {
  code?: string;
  path?: string;
  message: string;
  suggestedFix?: string;
}

export interface PendingWarningState {
  action: ExtAppActionItem;
  params?: ExtAppActionExecuteParams;
  diagnostics: BillActionWarningDiagnostic[];
}

export interface BillActionBarProps {
  /** 单据实体名（如动态传入，严禁写死） */
  objectType: string;
  /** 单据主键 ID */
  objectId: string;
  /** 可选乐观锁版本号；未传时自动使用 sdk.action.list 返回的 dataVersion */
  dataVersion?: number;
  /** 外部变更该值时自动重新拉取可用动作列表 */
  refreshKey?: number | string;
  /** 动作执行成功回调（适合触发外部刷新详情/列表） */
  onSuccess?: (result: ExtAppActionExecuteResult, action: ExtAppActionItem) => void;
  /** 动作执行失败回调 */
  onError?: (error: unknown, action: ExtAppActionItem) => void;
  /** 动作列表加载完成回调 */
  onActionsLoaded?: (result: ExtAppActionListResult) => void;
  /** 紧凑尺寸，默认 false */
  compact?: boolean;
  className?: string;
  /** 可选；未传时通过 getExtAppSdk() 获取 */
  sdk?: ExtAppSdk;
}
