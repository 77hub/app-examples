import React, { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Drawer, Modal } from '../../primitives';
import { BillComments } from './BillComments';
import type { BillCommentsLinkProps } from './types';

export const BillCommentsLink: React.FC<BillCommentsLinkProps> = ({
  objectType,
  objectId,
  fnName = 'erpComments',
  readonly = false,
  maxLength = 500,
  initialData,
  label = '评论',
  count,
  variant = 'modal',
  onCountChange,
  className = '',
  sdk,
}) => {
  const [open, setOpen] = useState(false);
  const [syncedCount, setSyncedCount] = useState<number | undefined>(
    count ?? initialData?.length,
  );

  const displayCount = syncedCount ?? count;
  const title = displayCount !== undefined ? `${label}（${displayCount}）` : label;

  const panel = (
    <BillComments
      sdk={sdk}
      objectType={objectType}
      objectId={objectId}
      fnName={fnName}
      readonly={readonly}
      maxLength={maxLength}
      initialData={initialData}
      showHeader={false}
      onCountChange={(next) => {
        setSyncedCount(next);
        onCountChange?.(next);
      }}
    />
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted ${className}`.trim()}
      >
        <MessageSquare className="h-3.5 w-3.5 text-primary" />
        <span>{label}</span>
        {displayCount !== undefined && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {displayCount}
          </span>
        )}
      </button>

      {variant === 'drawer' ? (
        <Drawer open={open} onClose={() => setOpen(false)} title={title} size="md">
          {panel}
        </Drawer>
      ) : (
        <Modal open={open} onClose={() => setOpen(false)} title={title} size="md">
          {panel}
        </Modal>
      )}
    </>
  );
};
