import { useEffect, useState } from 'react';
import {
  getExtAppSdk,
  type ExtAppNavCriteria,
  type ExtAppNavigateOptions,
  type ExtAppOpenListOptions,
  type ExtAppOpenRecordOptions,
  type ExtAppOpenReportOptions,
  type ExtAppSdk,
} from '@77hub/app-sdk';
import type { NavDrilldownTarget } from './types';

const MAX_CRITERIA_ITEMS = 20;
const MAX_CRITERIA_IN_ITEMS = 100;

function resolveSdk(sdk?: ExtAppSdk): ExtAppSdk {
  return sdk ?? getExtAppSdk();
}

/**
 * 在前端提前校验结构化 criterias，确保符合平台协议限制（≤20 项，in/notIn ≤100 项）。
 */
export function validateNavCriterias(
  criterias?: readonly ExtAppNavCriteria[],
): readonly ExtAppNavCriteria[] | undefined {
  if (!criterias || criterias.length === 0) return undefined;
  if (criterias.length > MAX_CRITERIA_ITEMS) {
    throw new Error(`导航筛选条件最多支持 ${MAX_CRITERIA_ITEMS} 项`);
  }
  for (let i = 0; i < criterias.length; i += 1) {
    const item = criterias[i];
    if (!item.field || !item.field.trim()) {
      throw new Error(`第 ${i + 1} 条导航筛选条件缺少字段名 field`);
    }
    if (
      (item.op === 'in' || item.op === 'notIn') &&
      Array.isArray(item.value) &&
      item.value.length > MAX_CRITERIA_IN_ITEMS
    ) {
      throw new Error(
        `筛选字段 ${item.field} 的 ${item.op} 列表长度不能超过 ${MAX_CRITERIA_IN_ITEMS} 项`,
      );
    }
  }
  return criterias;
}

/** 穿透打开标准 ERP 单据/档案详情页 */
export async function openBillRecord(
  entityType: string,
  id: string,
  options?: ExtAppOpenRecordOptions,
  sdk?: ExtAppSdk,
): Promise<void> {
  if (!entityType.trim() || !id.trim()) {
    throw new Error('openBillRecord 需要非空的 entityType 与 id');
  }
  await resolveSdk(sdk).nav.openRecord(entityType.trim(), id.trim(), options);
}

/** 穿透打开标准 ERP 列表页（支持结构化 criterias 筛选条件） */
export async function openBillList(
  entityType: string,
  options?: ExtAppOpenListOptions,
  sdk?: ExtAppSdk,
): Promise<void> {
  if (!entityType.trim()) {
    throw new Error('openBillList 需要非空的 entityType');
  }
  const criterias = validateNavCriterias(options?.criterias);
  await resolveSdk(sdk).nav.openList(entityType.trim(), {
    ...options,
    ...(criterias ? { criterias } : {}),
  });
}

/** 穿透打开标准 ERP 报表页（支持结构化 criterias 筛选条件） */
export async function openErpReport(
  options: ExtAppOpenReportOptions,
  sdk?: ExtAppSdk,
): Promise<void> {
  if (!options.groupId && !options.definitionId) {
    throw new Error('openErpReport 至少需要提供 groupId 或 definitionId');
  }
  const criterias = validateNavCriterias(options.criterias);
  await resolveSdk(sdk).nav.openReport({
    ...options,
    ...(criterias ? { criterias } : {}),
  });
}

/** 扩展应用内页面跳转 */
export async function openAppPage(
  pageCode: string,
  params?: Record<string, unknown>,
  options?: ExtAppNavigateOptions,
  sdk?: ExtAppSdk,
): Promise<void> {
  if (!pageCode.trim()) {
    throw new Error('openAppPage 需要非空的 pageCode');
  }
  await resolveSdk(sdk).nav.navigate(pageCode.trim(), params, options);
}

/** 统一分发任意 NavDrilldownTarget */
export async function navigateDrilldown(
  target: NavDrilldownTarget,
  sdk?: ExtAppSdk,
): Promise<void> {
  switch (target.kind) {
    case 'record':
      return openBillRecord(target.entityType, target.id, target.options, sdk);
    case 'list':
      return openBillList(target.entityType, target.options, sdk);
    case 'report':
      return openErpReport(target.options, sdk);
    case 'page':
      return openAppPage(target.pageCode, target.params, target.options, sdk);
  }
}

/** 安全读取字符串型 routeParams 参数 */
export function readRouteStringParam(
  routeParams: Readonly<Record<string, unknown>> | null | undefined,
  key: string,
): string {
  const raw = routeParams?.[key];
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return '';
}

/**
 * 响应式读取并订阅宿主传入的 routeParams（适配标准 ERP 通过 qiqi.page.openExtApp
 * 首次打开或复用已打开 Tab 重新带参激活的场景）。
 */
export function useExtAppRouteParams<
  T extends Record<string, unknown> = Record<string, unknown>,
>(sdk?: ExtAppSdk): { params: Partial<T>; ready: boolean } {
  const [params, setParams] = useState<Partial<T>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const resolvedSdk = resolveSdk(sdk);

    resolvedSdk.context
      .getContext({ signal: resolvedSdk.lifecycle.signal })
      .then((ctx) => {
        if (!active) return;
        setParams((ctx.routeParams ?? {}) as Partial<T>);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const unsubscribe = resolvedSdk.context.onContextChange((nextCtx) => {
      if (!active) return;
      setParams((nextCtx.routeParams ?? {}) as Partial<T>);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [sdk]);

  return { params, ready };
}
