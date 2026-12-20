import React, { useState } from 'react';
import { History } from 'lucide-react';
import { Drawer, Modal } from '../../primitives';
import { ApprovalHistory } from './ApprovalHistory';
import type { ApprovalHistoryLinkProps } from './types';

export const ApprovalHistoryLink: React.FC<ApprovalHistoryLinkProps> = ({
  objectType,
  objectId,
  fnName = 'erpApprovalHistory',
  initialData,
  label = '审批记录',
  count,
  variant = 'drawer',
  className = '',
  sdk,
}) => {
  const [open, setOpen] = useState(false);
  const [syncedCount, setSyncedCount] = useState<number | undefined>(
    count ?? initialData?.length,
  );

  const displayCount = syncedCount ?? count;

  const panel = (
    <ApprovalHistory
      sdk={sdk}
      objectType={objectType}
      objectId={objectId}
      fnName={fnName}
      initialData={initialData}
      showHeader={false}
      onCountChange={(next) => setSyncedCount(next)}
    />
  );

  const title =
    displayCount !== undefined ? `${label}（${displayCount}）` : label;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted ${className}`.trim()}
      >
        <History className="h-3.5 w-3.5 text-primary" />
        <span>{label}</span>
        {displayCount !== undefined && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {displayCount}
          </span>
        )}
      </button>

      {variant === 'modal' ? (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={title}
          description="按待办置顶、时间倒序展示完整审批流转记录"
          size="md"
        >
          {panel}
        </Modal>
      ) : (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          title={title}
          description="按待办置顶、时间倒序展示完整审批流转记录"
          size="md"
        >
          {panel}
        </Drawer>
      )}
    </>
  );
};
