import type React from 'react';
import type {
  ExtAppNavigateOptions,
  ExtAppOpenListOptions,
  ExtAppOpenRecordOptions,
  ExtAppOpenReportOptions,
  ExtAppSdk,
} from '@77hub/app-sdk';

export type NavDrilldownTarget =
  | {
      kind: 'record';
      entityType: string;
      id: string;
      options?: ExtAppOpenRecordOptions;
    }
  | {
      kind: 'list';
      entityType: string;
      options?: ExtAppOpenListOptions;
    }
  | {
      kind: 'report';
      options: ExtAppOpenReportOptions;
    }
  | {
      kind: 'page';
      pageCode: string;
      params?: Record<string, unknown>;
      options?: ExtAppNavigateOptions;
    };

export interface NavDrilldownLinkProps {
  target: NavDrilldownTarget;
  children: React.ReactNode;
  /** 视觉形态：内联文字链接或描边按钮，默认 'link' */
  variant?: 'link' | 'button';
  /** 是否显示穿透箭头图标，默认 true */
  showIcon?: boolean;
  disabled?: boolean;
  title?: string;
  onNavigateSuccess?: () => void;
  onNavigateError?: (error: unknown) => void;
  className?: string;
  /** 可选；未传时通过 getExtAppSdk() 获取 */
  sdk?: ExtAppSdk;
}
