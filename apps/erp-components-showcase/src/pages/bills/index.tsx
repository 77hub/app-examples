import React, { useMemo, useState } from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { Plus } from 'lucide-react';
import '../../styles/globals.css';
import { Modal } from '../../../../../components/primitives';
import { BillList, type BillListColumn, type BillListRow } from '../../../../../components/erp/bill-list';
import { BillForm } from '../../../../../components/erp/bill-form';
import { ApprovalHistoryLink } from '../../../../../components/erp/approval-history';
import { BillCommentsLink } from '../../../../../components/erp/bill-comments';
import { BillAttachmentsLink } from '../../../../../components/erp/bill-attachments';
import { NavDrilldownLink } from '../../../../../components/erp/nav-drilldown';
import { ShowcaseHeader } from '../../components/ShowcaseHeader';
import {
  BUILTIN_ENTITY_PRESETS,
  COMMON_STATUS_TABS,
  resolveEntityPreset,
  todayDateString,
} from '../../lib/entity-presets';
import { BillDetailDrawer } from './components/BillDetailDrawer';

export interface BillsShowcasePageProps {
  sdk: ExtAppSdk;
}

const SAFE_ENTITY_RE = /^[A-Za-z][A-Za-z0-9_]{1,63}$/;

function toCount(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() && Number.isFinite(Number(raw))) return Number(raw);
  return undefined;
}

export default function BillsShowcasePage({ sdk }: BillsShowcasePageProps) {
  const [entity, setEntity] = useState('PurOrder');
  const [customEntityInput, setCustomEntityInput] = useState('');
  const [selectedRow, setSelectedRow] = useState<BillListRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const preset = useMemo(() => resolveEntityPreset(entity), [entity]);

  const handleSelectEntity = (nextEntity: string) => {
    const trimmed = nextEntity.trim();
    if (!trimmed) return;
    if (!SAFE_ENTITY_RE.test(trimmed)) {
      void sdk.ui.toast('warning', '请输入合法的业务实体名（以字母开头，仅含字母/数字/下划线）');
      return;
    }
    setEntity(trimmed);
    setSelectedRow(null);
  };

  const columns = useMemo<readonly BillListColumn<BillListRow>[]>(() => {
    const linkActionCol: BillListColumn<BillListRow> = {
      field: 'id',
      label: '协同与穿透',
      align: 'right',
      render: (_val, row) => {
        const billId = row.id ? String(row.id) : '';
        if (!billId) return '-';
        const attCount = preset.hasCollabCounts ? toCount(row.attachmentsCount) : undefined;
        const cmtCount = preset.hasCollabCounts ? toCount(row.commentsCount) : undefined;

        return (
          <div
            className="inline-flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <BillAttachmentsLink
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              count={attCount}
              variant="modal"
              className="h-7 px-2"
            />
            <BillCommentsLink
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              count={cmtCount}
              variant="modal"
              className="h-7 px-2"
            />
            <ApprovalHistoryLink
              sdk={sdk}
              objectType={preset.entity}
              objectId={billId}
              variant="drawer"
              className="h-7 px-2"
            />
            <NavDrilldownLink
              sdk={sdk}
              variant="button"
              target={{ kind: 'record', entityType: preset.entity, id: billId }}
              className="h-7 px-2"
            >
              详情
            </NavDrilldownLink>
          </div>
        );
      },
    };

    return [...preset.columns, linkActionCol];
  }, [preset, sdk]);

  const defaultSorts = useMemo(() => [{ field: 'businessDate', desc: true }], []);

  const initialFormValues = useMemo(() => ({ businessDate: todayDateString() }), []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ShowcaseHeader
        sdk={sdk}
        activePage="bills"
        extra={
          <>
            <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
              {BUILTIN_ENTITY_PRESETS.map((item) => {
                const active = item.entity === entity;
                return (
                  <button
                    key={item.entity}
                    type="button"
                    onClick={() => handleSelectEntity(item.entity)}
                    className={`h-7 rounded px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <form
              className="inline-flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                handleSelectEntity(customEntityInput);
              }}
            >
              <input
                type="text"
                value={customEntityInput}
                onChange={(e) => setCustomEntityInput(e.target.value)}
                placeholder="自定义实体名"
                className="h-8 w-32 rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                切换
              </button>
            </form>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建草稿</span>
            </button>
          </>
        }
      />

      <main className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
        <div className="rounded-lg border border-border bg-card p-4 shadow-soft">
          <BillList
            key={preset.entity}
            sdk={sdk}
            entity={preset.entity}
            columns={columns}
            statusField="billStatus"
            statusTabs={COMMON_STATUS_TABS}
            searchFields={preset.searchFields}
            searchPlaceholder={`搜索${preset.label}编码或备注...`}
            filters={preset.filters}
            extraFields={preset.extraFields}
            defaultSorts={defaultSorts}
            pageSize={15}
            refreshKey={refreshKey}
            onRowClick={(row) => setSelectedRow(row)}
          />
        </div>
      </main>

      <BillDetailDrawer
        sdk={sdk}
        preset={preset}
        row={selectedRow}
        onClose={() => setSelectedRow(null)}
        onDataChanged={() => setRefreshKey((k) => k + 1)}
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`新建${preset.label}草稿`}
        description={`调用 erpSaveBillDraft（实体：${preset.entity}）`}
        size="xl"
      >
        <BillForm
          key={`${preset.entity}-${createOpen ? 'open' : 'closed'}`}
          sdk={sdk}
          entity={preset.entity}
          fields={preset.formFields}
          subTable={preset.formSubTable}
          initialValues={initialFormValues}
          submitLabel="保存草稿"
          onCancel={() => setCreateOpen(false)}
          onSuccess={() => {
            setCreateOpen(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      </Modal>
    </div>
  );
}
