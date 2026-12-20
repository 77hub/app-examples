/**
 * 单据附件单函数 JSF 模板（拷贝至工程 functions/erpAttachments.ts 并注册到 app.manifest.json）。
 *
 * 与平台 Attachment 实体及 sdk.file.upload 返回句柄（ExtAppUploadHandle）100% 对齐：
 * - action: 'list'   查询单据关联的 Attachment 列表（含 uploadUser / createdUser）；
 * - action: 'bind'   将 sdk.file.upload 返回的 { key, fileName, size, storageLocationId, privateStorageId }
 *                    绑定创建为单据的 Attachment 记录；
 * - action: 'delete' 删除指定附件记录。
 *
 * 说明：若某类业务单据在租户侧限制直接写入 Attachment、要求随主单草稿一并提交，
 * 也可将上传句柄通过主单保存函数以 attachments: [{ editFlag: 'add', ... }] 随单绑定。
 */

export interface BindAttachmentInput {
  key?: string;
  fileName?: string;
  name?: string;
  size?: number;
  contentType?: string;
  type?: string;
  storageLocationId?: string;
  privateStorageId?: string;
}

export interface ErpAttachmentsPayload {
  action?: 'list' | 'bind' | 'delete';
  objectType?: string;
  objectId?: string;
  attachment?: BindAttachmentInput;
  attachmentId?: string;
}

const SAFE_ENTITY_RE = /^[A-Za-z][A-Za-z0-9_]{1,63}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeText(v: unknown, fallback = '', maxLen = 512): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  }
  return fallback;
}

function safeNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v.trim());
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function extractGraphqlRoot(res: JsfRestResponse<unknown> | undefined | null): Record<string, unknown> {
  if (!res || !isRecord(res.data)) return {};
  if (isRecord(res.data.data)) return res.data.data;
  return res.data;
}

async function handleList(objectType: string, objectId: string) {
  const gql = `query {
    attachments: Attachment(
      criteriaStr: "objectType = '${objectType}' and objectId = '${objectId}'",
      sorts: [{ name: "ordinal", isDesending: false }, { name: "createdTime", isDesending: true }],
      maxResult: 100
    ) {
      id ordinal name key size ext type storageLocationId privateStorageId uploadTime createdTime
      uploadUser { id name }
      createdUser { id name }
    }
  }`;

  const res = await graphql(gql);
  if (!res || res.status !== 'success') {
    return {
      success: false,
      code: safeText(res?.code, 'ATTACHMENT_LIST_FAILED', 64),
      message: safeText(res?.message, '查询附件列表失败', 300),
    };
  }

  const root = extractGraphqlRoot(res);
  const rawList = Array.isArray(root.attachments) ? root.attachments : [];

  const items = rawList.filter(isRecord).map((att) => {
    const uploadUser = isRecord(att.uploadUser) ? att.uploadUser : null;
    const createdUser = isRecord(att.createdUser) ? att.createdUser : null;
    return {
      id: safeText(att.id, '', 64),
      name: safeText(att.name, '未命名附件', 255),
      key: safeText(att.key, '', 512),
      size: Math.max(0, Math.trunc(safeNumber(att.size, 0))),
      ext: safeText(att.ext, '', 24),
      type: safeText(att.type, '', 128),
      storageLocationId: safeText(att.storageLocationId, '', 64),
      privateStorageId: safeText(att.privateStorageId, '', 64),
      uploadUserName: safeText(uploadUser?.name || createdUser?.name, '', 64),
      uploadTime: att.uploadTime || att.createdTime || null,
    };
  });

  return {
    success: true,
    objectType,
    objectId,
    count: items.length,
    items,
  };
}

async function handleBind(
  objectType: string,
  objectId: string,
  rawAtt: BindAttachmentInput | undefined,
) {
  if (!isRecord(rawAtt)) {
    return { success: false, code: 'MISSING_ATTACHMENT', message: '缺少待绑定的上传句柄' };
  }

  const key = safeText(rawAtt.key, '', 512);
  const name = safeText(rawAtt.fileName || rawAtt.name, '', 255);
  if (!key || !name) {
    return { success: false, code: 'INVALID_ATTACHMENT', message: '附件 key 或文件名不能为空' };
  }

  const size = Math.max(0, Math.trunc(safeNumber(rawAtt.size, 0)));
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx > 0 ? name.slice(dotIdx + 1).toLowerCase().slice(0, 24) : '';
  const mimeType = safeText(rawAtt.contentType || rawAtt.type, '', 128);
  const storageLocationId = safeText(rawAtt.storageLocationId, 'StorageLocation.s3', 64);
  const privateStorageId = safeText(rawAtt.privateStorageId, '', 64);

  const recordData: Record<string, unknown> = {
    objectType,
    objectId,
    key,
    name,
    size,
    ext,
    ...(mimeType ? { type: mimeType } : {}),
    storageLocationId,
    ...(privateStorageId ? { privateStorageId } : {}),
    uploadTime: Date.now(),
  };

  let res: JsfRestResponse<Record<string, unknown> | string>;
  try {
    res = await create<Record<string, unknown> | string>('Attachment', recordData);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'ATTACHMENT_BIND_EXCEPTION', message: `绑定附件异常：${msg}` };
  }

  if (!res || res.status !== 'success') {
    return {
      success: false,
      code: safeText(res?.code, 'ATTACHMENT_BIND_FAILED', 64),
      message: safeText(res?.message, '绑定附件失败', 300),
    };
  }

  const created = res.data;
  const id =
    typeof created === 'string'
      ? created
      : isRecord(created)
        ? safeText(created.id, '', 64)
        : '';

  return {
    success: true,
    id,
    objectType,
    objectId,
    name,
    size,
    ext,
  };
}

async function handleDelete(objectType: string, objectId: string, attachmentId: string) {
  if (!attachmentId || !SAFE_ID_RE.test(attachmentId)) {
    return { success: false, code: 'INVALID_ATTACHMENT_ID', message: '请提供合法的附件 ID' };
  }

  // 校验目标附件归属当前单据，防止跨单据越权删除
  const checkGql = `query {
    attachments: Attachment(criteriaStr: "id = '${attachmentId}'", maxResult: 1) {
      id objectType objectId
    }
  }`;
  let checkRes: JsfRestResponse<unknown>;
  try {
    checkRes = await graphql(checkGql);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'ATTACHMENT_VERIFY_EXCEPTION', message: `校验附件归属异常：${msg}` };
  }

  if (!checkRes || checkRes.status !== 'success') {
    return {
      success: false,
      code: safeText(checkRes?.code, 'ATTACHMENT_VERIFY_FAILED', 64),
      message: safeText(checkRes?.message, '校验附件归属失败', 300),
    };
  }

  const root = extractGraphqlRoot(checkRes);
  const matched = Array.isArray(root.attachments) ? root.attachments : [];
  const target = matched.length > 0 && isRecord(matched[0]) ? matched[0] : null;
  if (!target) {
    return { success: false, code: 'ATTACHMENT_NOT_FOUND', message: '目标附件不存在或无权访问' };
  }
  if (
    safeText(target.objectType, '', 64) !== objectType ||
    safeText(target.objectId, '', 64) !== objectId
  ) {
    return {
      success: false,
      code: 'ATTACHMENT_FORBIDDEN',
      message: '目标附件不属于当前单据，拒绝删除',
    };
  }

  let res: JsfRestResponse<unknown>;
  try {
    res = await remove('Attachment', attachmentId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'ATTACHMENT_DELETE_EXCEPTION', message: `删除附件异常：${msg}` };
  }

  if (!res || res.status !== 'success') {
    return {
      success: false,
      code: safeText(res?.code, 'ATTACHMENT_DELETE_FAILED', 64),
      message: safeText(res?.message, '删除附件失败', 300),
    };
  }

  return { success: true, id: attachmentId };
}

export default async function main(payload: ErpAttachmentsPayload) {
  const action =
    payload?.action === 'bind' || payload?.action === 'delete' ? payload.action : 'list';
  const objectType = safeText(payload?.objectType, '', 64);
  const objectId = safeText(payload?.objectId, '', 64);

  if (!objectType || !SAFE_ENTITY_RE.test(objectType)) {
    return { success: false, code: 'INVALID_OBJECT_TYPE', message: '请提供合法的业务实体名' };
  }
  if (!objectId || !SAFE_ID_RE.test(objectId)) {
    return { success: false, code: 'INVALID_OBJECT_ID', message: '请提供合法的单据 ID' };
  }

  if (action === 'bind') {
    return handleBind(objectType, objectId, payload?.attachment);
  }
  if (action === 'delete') {
    return handleDelete(objectType, objectId, safeText(payload?.attachmentId, '', 64));
  }
  return handleList(objectType, objectId);
}
