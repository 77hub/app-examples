import React, { useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import {
  BillStatusBadge,
  Drawer,
  formatDate,
  formatMoney,
} from '../../../../../../components/primitives';
import { BillActionBar } from '../../../../../../components/erp/bill-action-bar';
import { ApprovalHistory } from '../../../../../../components/erp/approval-history';
import { BillComments } from '../../../../../../components/erp/bill-comments';
import { BillAttachments } from '../../../../../../components/erp/bill-attachments';
import { NavDrilldownLink } from '../../../../../../components/erp/nav-drilldown';
import { getValueByPath, type BillListRow } from '../../../../../../components/erp/bill-list';
import type { ShowcaseEntityPreset } from '../../../lib/entity-presets';

export interface BillDetailDrawerProps {
  sdk: ExtAppSdk;
  preset: ShowcaseEntityPreset;
  row: BillListRow | null;
  onClose: () => void;
  onDataChanged: () => void;
}

export const BillDetailDrawer: React.FC<BillDetailDrawerProps> = ({
  sdk,
  preset,
  row,
  onClose,
  onDataChanged,
}) => {
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const billId = row?.id ? String(row.id) : '';
  const billCode = row?.code ? String(row.code) : billId;
  const billStatus = row?.billStatus ? String(row.billStatus) : '';
  const counterpartVal = preset.counterpartField
    ? getValueByPath(row ?? {}, preset.counterpartField)
    : undefined;
  const orgName = getValueByPath(row ?? {}, 'createdOrg.name');

  const handleActionSuccess = () => {
    setDetailRefreshKey((k) => k + 1);
    onDataChanged();
  };

  return (
    <Drawer
      open={Boolean(row && billId)}
      onClose={onClose}
      size="xl"
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold">{billCode}</span>
          {billStatus && <BillStatusBadge status={billStatus} />}
        </div>
      }
      description={`${preset.label}（${preset.entity}）`}
      footer={
        billId ? (
          <div className="flex w-full items-center justify-between gap-2">
            <NavDrilldownLink
              sdk={sdk}
              variant="button"
              target={{ kind: 'record', entityType: preset.entity, id: billId }}
            >
              在标准 ERP 打开详情
            </NavDrilldownLink>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              关闭
            </button>
          </div>
        ) : null
      }
    >
      {row && billId && (
        <div className="space-y-5">
          {/* 单据基础摘要 */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/25 p-3.5 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[11px] text-muted-foreground">业务日期</div>
              <div className="mt-0.5 font-medium tabular-nums text-foreground">
                {formatDate(row.businessDate)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">所属组织</div>
              <div className="mt-0.5 truncate font-medium text-foreground">
                {orgName ? String(orgName) : '-'}
              </div>
            </div>
            {preset.counterpartLabel && (
              <div>
                <div className="text-[11px] text-muted-foreground">{preset.counterpartLabel}</div>
                <div className="mt-0.5 truncate font-medium text-foreground">
                  {counterpartVal ? String(counterpartVal) : '-'}
                </div>
              </div>
            )}
            {preset.hasAmount && (
              <div>
                <div className="text-[11px] text-muted-foreground">原币金额</div>
                <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                  {formatMoney(row.originAmount, { currency: '¥' })}
                </div>
              </div>
            )}
          </div>

          {/* 审批操作栏（真实 sdk.action.list / sdk.action.execute） */}
          <section className="rounded-lg border border-border bg-card p-3.5">
            <div className="mb-2 text-xs font-semibold text-foreground">业务动作与审批操作</div>
            <BillActionBar
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              refreshKey={detailRefreshKey}
              onSuccess={handleActionSuccess}
            />
          </section>

          {/* 区块内嵌形态：审批历史 + 评论 + 附件 */}
          <section className="rounded-lg border border-border bg-card p-3.5">
            <ApprovalHistory
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              refreshKey={detailRefreshKey}
            />
          </section>

          <section className="rounded-lg border border-border bg-card p-3.5">
            <BillComments
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              refreshKey={detailRefreshKey}
            />
          </section>

          <section className="rounded-lg border border-border bg-card p-3.5">
            <BillAttachments
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              refreshKey={detailRefreshKey}
            />
          </section>
        </div>
      )}
    </Drawer>
  );
};
