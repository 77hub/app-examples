/**
 * 通用单据草稿保存 JSF 模板（Copy-and-Own，拷贝至工程 functions/erpSaveBillDraft.ts 使用）。
 *
 * 关键契约示范：
 * 1. 强制 asUser 身份执行（严禁传 asAdmin: true）；
 * 2. 默认写单模式下，所有日期/时间字段必须传毫秒时间戳（number）；
 * 3. 新建单据（BILL）自动按 entity 动态查询可用 BillType / BusinessType，不硬编码任何实体或 ID；
 * 4. 实际项目上线前，建议在 ALLOWED_ENTITIES 中限定本应用允许写入的业务实体白名单。
 */

export interface SaveBillDraftPayload {
  /** 目标业务实体名 */
  entity?: string;
  /** 编辑态单据 ID（空则新建草稿） */
  id?: string;
  /** 主表字段数据 */
  data?: Record<string, unknown>;
  /** 可选子表集合字段名 */
  itemsField?: string;
  /** 可选子表明细数组（每行支持 editFlag: 'add' | 'update' | 'delete'） */
  items?: Array<Record<string, unknown>>;
  /** 需要从日期字符串转换为毫秒时间戳的字段名列表（支持 'itemsField.colName'） */
  dateFields?: string[];
}

const SAFE_ENTITY_RE = /^[A-Za-z][A-Za-z0-9_]{1,63}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// 交付项目可按需填写实体白名单；留空则允许通过合法实体标识符校验的当前用户有权限写入的实体
const ALLOWED_ENTITIES: readonly string[] = [];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeText(v: unknown, fallback = '', maxLen = 500): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  }
  return fallback;
}

function parseTimestampMs(raw: unknown): { valid: boolean; value?: number } {
  if (raw === null || raw === undefined || raw === '') {
    return { valid: true, value: undefined };
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0
      ? { valid: true, value: Math.trunc(raw) }
      : { valid: false };
  }
  const str = String(raw).trim();
  if (!str) return { valid: true, value: undefined };
  if (/^\d{10,15}$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) && n > 0 ? { valid: true, value: Math.trunc(n) } : { valid: false };
  }
  const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const mo = Number(dateOnly[2]);
    const d = Number(dateOnly[3]);
    const check = new Date(Date.UTC(y, mo - 1, d));
    if (
      check.getUTCFullYear() === y &&
      check.getUTCMonth() === mo - 1 &&
      check.getUTCDate() === d
    ) {
      // 东八区零点毫秒时间戳，与 ERP 业务日期契约对齐
      return { valid: true, value: Date.UTC(y, mo - 1, d) - 8 * 3600 * 1000 };
    }
    return { valid: false };
  }
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) && parsed > 0
    ? { valid: true, value: Math.trunc(parsed) }
    : { valid: false };
}

function extractGraphqlRoot(res: JsfRestResponse<unknown> | undefined | null): Record<string, unknown> {
  if (!res || !isRecord(res.data)) return {};
  if (isRecord(res.data.data)) return res.data.data;
  return res.data;
}

function extractFailure(
  res: JsfRestResponse<unknown> | undefined | null,
  fallbackCode: string,
  fallbackMessage: string,
) {
  const details: Array<{ code?: string; fieldPath?: string; message: string }> = [];
  const args = res && isRecord(res.args) ? res.args : null;
  const problems = args && isRecord(args.problems) ? args.problems : null;
  if (problems) {
    for (const group of Object.values(problems)) {
      if (!isRecord(group)) continue;
      for (const level of ['ERROR', 'error', 'WARN', 'warn']) {
        const list = group[level];
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (!isRecord(item)) continue;
          const msg = safeText(item.message, '', 300);
          if (msg) {
            details.push({
              ...(typeof item.code === 'string' ? { code: item.code } : {}),
              ...(typeof item.fieldPath === 'string' ? { fieldPath: item.fieldPath } : {}),
              message: msg,
            });
          }
        }
      }
    }
  }
  const message =
    details.length > 0
      ? details.map((d) => d.message).join('；')
      : safeText(res?.message || res?.description, fallbackMessage, 300);

  return {
    success: false,
    code: safeText(details[0]?.code || res?.code, fallbackCode, 64),
    message,
    ...(details.length > 0 ? { details } : {}),
  };
}

async function resolveDefaultBillType(entity: string): Promise<{
  billTypeId: string;
  businessTypeId: string;
}> {
  const gql = `query {
    billTypes: BillType(criteriaStr: "objectType = '${entity}' and isDisabled = false", maxResult: 10) {
      id
      isDisabled
      businessTypes {
        businessTypeId
        businessType { id isDisabled }
      }
    }
  }`;
  const res = await graphql(gql);
  if (!res || res.status !== 'success') {
    return { billTypeId: '', businessTypeId: '' };
  }
  const root = extractGraphqlRoot(res);
  const billTypes = Array.isArray(root.billTypes) ? root.billTypes : [];

  for (const bt of billTypes) {
    if (!isRecord(bt) || typeof bt.id !== 'string' || bt.isDisabled === true) continue;
    const bizList = Array.isArray(bt.businessTypes) ? bt.businessTypes : [];
    for (const item of bizList) {
      if (!isRecord(item)) continue;
      const bizObj = isRecord(item.businessType) ? item.businessType : null;
      const bizId = safeText(bizObj?.id || item.businessTypeId, '', 64);
      if (bizId && bizObj?.isDisabled !== true) {
        return { billTypeId: bt.id, businessTypeId: bizId };
      }
    }
  }
  for (const bt of billTypes) {
    if (isRecord(bt) && typeof bt.id === 'string' && bt.isDisabled !== true) {
      return { billTypeId: bt.id, businessTypeId: '' };
    }
  }
  return { billTypeId: '', businessTypeId: '' };
}

export default async function main(payload: SaveBillDraftPayload) {
  const entity = safeText(payload?.entity, '', 64);
  if (!entity || !SAFE_ENTITY_RE.test(entity)) {
    return { success: false, code: 'INVALID_ENTITY', message: '请提供合法的业务实体名' };
  }
  if (ALLOWED_ENTITIES.length > 0 && !ALLOWED_ENTITIES.includes(entity)) {
    return { success: false, code: 'ENTITY_NOT_ALLOWED', message: `实体 ${entity} 未在允许写入白名单中` };
  }

  const editId = safeText(payload?.id, '', 64);
  const isUpdate = Boolean(editId);
  if (isUpdate && !SAFE_ID_RE.test(editId)) {
    return { success: false, code: 'INVALID_BILL_ID', message: '单据 ID 格式不合法' };
  }

  const rawData = isRecord(payload?.data) ? { ...payload.data } : {};
  const dateFieldSet = new Set<string>(['businessDate', ...(payload?.dateFields ?? [])]);

  // 1. 统一将主表日期字段转换为毫秒时间戳
  for (const field of dateFieldSet) {
    if (field.includes('.')) continue;
    if (!(field in rawData)) continue;
    const parsed = parseTimestampMs(rawData[field]);
    if (!parsed.valid) {
      return {
        success: false,
        code: 'INVALID_DATE_FIELD',
        message: `日期字段 ${field} 格式无效（应为 YYYY-MM-DD 或毫秒时间戳）`,
      };
    }
    if (parsed.value !== undefined) {
      rawData[field] = parsed.value;
    } else {
      delete rawData[field];
    }
  }

  // 2. 自动补齐单据必填系统字段（createdOrgId / billTypeId / businessTypeId / billStatus）
  if (!rawData.createdOrgId) {
    const orgId = safeText(userContext?.currentOrgId || userContext?.orgId, '', 64);
    if (orgId) rawData.createdOrgId = orgId;
  }

  if (!isUpdate) {
    if (!rawData.billStatus) rawData.billStatus = 'BillStatus.draft';
    if (!rawData.billTypeId) {
      const resolved = await resolveDefaultBillType(entity);
      if (resolved.billTypeId) rawData.billTypeId = resolved.billTypeId;
      if (resolved.businessTypeId && !rawData.businessTypeId) {
        rawData.businessTypeId = resolved.businessTypeId;
      }
    }
  } else {
    rawData.id = editId;
  }

  // 3. 处理子表明细行及明细日期字段
  const itemsField = safeText(payload?.itemsField, '', 64);
  if (itemsField && SAFE_ENTITY_RE.test(itemsField) && Array.isArray(payload?.items)) {
    const subDateCols = Array.from(dateFieldSet)
      .filter((f) => f.startsWith(`${itemsField}.`))
      .map((f) => f.slice(itemsField.length + 1));

    const normalizedItems: Record<string, unknown>[] = [];
    for (let i = 0; i < payload.items.length; i += 1) {
      const row = payload.items[i];
      if (!isRecord(row)) continue;
      const flag = safeText(row.editFlag, row.id ? 'update' : 'add', 16);
      if (flag === 'delete') {
        const rowId = safeText(row.id, '', 64);
        if (rowId && SAFE_ID_RE.test(rowId)) {
          normalizedItems.push({ id: rowId, editFlag: 'delete' });
        }
        continue;
      }
      const itemCopy: Record<string, unknown> = {
        ...row,
        editFlag: flag,
        ordinal: typeof row.ordinal === 'number' ? row.ordinal : (i + 1) * 10,
      };
      for (const col of subDateCols) {
        if (!(col in itemCopy)) continue;
        const parsed = parseTimestampMs(itemCopy[col]);
        if (!parsed.valid) {
          return {
            success: false,
            code: 'INVALID_SUB_DATE',
            message: `第 ${i + 1} 行明细日期字段 ${col} 格式无效`,
          };
        }
        if (parsed.value !== undefined) itemCopy[col] = parsed.value;
        else delete itemCopy[col];
      }
      normalizedItems.push(itemCopy);
    }
    rawData[itemsField] = normalizedItems;
  }

  // 4. 以当前登录用户身份执行 create / update（严禁 asAdmin）
  let res: JsfRestResponse<Record<string, unknown> | string>;
  try {
    res = isUpdate
      ? await update<Record<string, unknown> | string>(entity, rawData)
      : await create<Record<string, unknown> | string>(entity, rawData);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'ERP_SAVE_EXCEPTION', message: `保存单据异常：${msg}` };
  }

  if (!res || res.status !== 'success') {
    return extractFailure(res, 'ERP_SAVE_FAILED', '保存单据草稿失败');
  }

  const saved = res.data;
  const savedId =
    typeof saved === 'string'
      ? saved
      : isRecord(saved)
        ? safeText(saved.id, editId, 64)
        : editId;
  const savedCode = isRecord(saved) ? safeText(saved.code, '', 80) : '';

  return {
    success: true,
    mode: isUpdate ? 'update' : 'create',
    id: savedId,
    code: savedCode,
    billStatus: safeText(rawData.billStatus, 'BillStatus.draft', 48),
  };
}
