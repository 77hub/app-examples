import React from 'react';
import type { ExtAppSdk } from '@77hub/app-sdk';
import { BarChart3, FileSpreadsheet, Kanban, Layers, Table2 } from 'lucide-react';
import { openAppPage } from '../../../../components/erp/nav-drilldown';

export type ShowcasePageCode = 'bills' | 'virtual-grid' | 'planning-views' | 'analytics';

interface NavTabItem {
  code: ShowcasePageCode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_TABS: readonly NavTabItem[] = [
  { code: 'bills', label: '单据业务组件', icon: FileSpreadsheet },
  { code: 'virtual-grid', label: '表格与树形视图', icon: Table2 },
  { code: 'planning-views', label: '看板与排期视图', icon: Kanban },
  { code: 'analytics', label: '经营图表与穿透', icon: BarChart3 },
];

export interface ShowcaseHeaderProps {
  sdk: ExtAppSdk;
  activePage: ShowcasePageCode;
  extra?: React.ReactNode;
}

export const ShowcaseHeader: React.FC<ShowcaseHeaderProps> = ({ sdk, activePage, extra }) => {
  const handleSwitchPage = (code: ShowcasePageCode) => {
    if (code === activePage) return;
    void openAppPage(code, undefined, undefined, sdk).catch((err) => {
      const msg = err instanceof Error ? err.message : '页面切换失败';
      void sdk.ui.toast('error', msg);
    });
  };

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Layers className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-foreground">
              ERP 组件工作台
            </span>
          </div>

          <nav className="flex items-center gap-1 rounded-lg bg-muted/70 p-0.5" aria-label="功能页切换">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.code === activePage;
              return (
                <button
                  key={tab.code}
                  type="button"
                  onClick={() => handleSwitchPage(tab.code)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {extra && <div className="flex flex-wrap items-center gap-2">{extra}</div>}
      </div>
    </header>
  );
};
