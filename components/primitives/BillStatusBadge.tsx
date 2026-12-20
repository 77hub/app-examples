import React from 'react';

export type BillStatusTone = 'neutral' | 'warning' | 'success' | 'danger' | 'info' | 'muted';

export interface BillStatusConfig {
  label: string;
  tone: BillStatusTone;
}

export interface BillStatusBadgeProps {
  /** 单据状态值，如 'BillStatus.draft'、'BillStatus.approving'、'effective' 等 */
  status?: string | null;
  /** 显式覆盖展示文案（如从 sdk.data.describeEntity 枚举翻译获得） */
  label?: string;
  /** 自定义状态映射，会覆盖或扩展默认映射 */
  statusMap?: Record<string, BillStatusConfig>;
  size?: 'sm' | 'md';
  className?: string;
}

const DEFAULT_STATUS_MAP: Record<string, BillStatusConfig> = {
  draft: { label: '草稿', tone: 'neutral' },
  unsubmitted: { label: '未提交', tone: 'neutral' },
  approving: { label: '审批中', tone: 'warning' },
  submitted: { label: '已提交', tone: 'warning' },
  auditing: { label: '审批中', tone: 'warning' },
  effective: { label: '已生效', tone: 'success' },
  approved: { label: '已生效', tone: 'success' },
  completed: { label: '已完成', tone: 'success' },
  denied: { label: '已驳回', tone: 'danger' },
  rejected: { label: '已驳回', tone: 'danger' },
  recalled: { label: '已撤回', tone: 'info' },
  withdrawn: { label: '已撤回', tone: 'info' },
  closed: { label: '已关闭', tone: 'muted' },
  aborted: { label: '已作废', tone: 'muted' },
  voided: { label: '已作废', tone: 'muted' },
  cancelled: { label: '已作废', tone: 'muted' },
};

const TONE_CLASSES: Record<BillStatusTone, { badge: string; dot: string }> = {
  neutral: {
    badge: 'border-border bg-muted text-muted-foreground',
    dot: 'bg-slate-400',
  },
  warning: {
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  success: {
    badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  danger: {
    badge: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  info: {
    badge: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  muted: {
    badge: 'border-border bg-muted/60 text-muted-foreground/80',
    dot: 'bg-slate-400/70',
  },
};

function resolveStatusConfig(
  rawStatus: string | null | undefined,
  customMap?: Record<string, BillStatusConfig>,
): BillStatusConfig {
  const raw = (rawStatus ?? '').trim();
  if (!raw) {
    return { label: '未知状态', tone: 'neutral' };
  }
  if (customMap?.[raw]) return customMap[raw];

  const shortKey = raw.includes('.') ? raw.slice(raw.lastIndexOf('.') + 1) : raw;
  const lowerShort = shortKey.toLowerCase();

  if (customMap?.[shortKey]) return customMap[shortKey];
  if (customMap?.[lowerShort]) return customMap[lowerShort];
  if (DEFAULT_STATUS_MAP[lowerShort]) return DEFAULT_STATUS_MAP[lowerShort];

  return { label: shortKey, tone: 'neutral' };
}

export const BillStatusBadge: React.FC<BillStatusBadgeProps> = ({
  status,
  label,
  statusMap,
  size = 'sm',
  className = '',
}) => {
  const cfg = resolveStatusConfig(status, statusMap);
  const tone = TONE_CLASSES[cfg.tone] ?? TONE_CLASSES.neutral;
  const sizeClass =
    size === 'md' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[11px] gap-1';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border font-medium leading-none ${tone.badge} ${sizeClass} ${className}`.trim()}
      data-bill-status={status ?? ''}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
      <span>{label || cfg.label}</span>
    </span>
  );
};
