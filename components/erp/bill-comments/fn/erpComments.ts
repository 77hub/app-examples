/**
 * 单据评论单函数 JSF 模板（拷贝至工程 functions/erpComments.ts 并注册到 app.manifest.json）。
 *
 * 支持 action: 'list' | 'create'：
 * - list：查询 Comment 列表并批量反查缺失的发表人 User 姓名；
 * - create：校验后调用 asUser create('Comment', ...) 写入评论并返回标准条目。
 */

export interface ErpCommentsPayload {
  action?: 'list' | 'create';
  objectType?: string;
  objectId?: string;
  content?: string;
  replyToId?: string;
}

const SAFE_ENTITY_RE = /^[A-Za-z][A-Za-z0-9_]{1,63}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeText(v: unknown, fallback = '', maxLen = 1000): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  }
  return fallback;
}

function extractGraphqlRoot(res: JsfRestResponse<unknown> | undefined | null): Record<string, unknown> {
  if (!res || !isRecord(res.data)) return {};
  if (isRecord(res.data.data)) return res.data.data;
  return res.data;
}

async function lookupUserNames(userIds: Set<string>): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const validIds = Array.from(userIds).filter((id) => SAFE_ID_RE.test(id)).slice(0, 100);
  if (validIds.length === 0) return map;

  const inClause = validIds.map((id) => `'${id}'`).join(',');
  const res = await graphql(`query {
    users: User(criteriaStr: "id in (${inClause})", maxResult: 100) {
      id
      name
    }
  }`);
  if (!res || res.status !== 'success') return map;
  const root = extractGraphqlRoot(res);
  const users = Array.isArray(root.users) ? root.users : [];
  for (const u of users) {
    if (isRecord(u) && typeof u.id === 'string' && typeof u.name === 'string' && u.name.trim()) {
      map.set(u.id, u.name.trim());
    }
  }
  return map;
}

async function handleList(objectType: string, objectId: string) {
  const gql = `query {
    comments: Comment(
      criteriaStr: "objectType = '${objectType}' and objectId = '${objectId}' and (isHidden = false or isHidden is null)",
      sorts: [{ name: "createdTime", isDesending: true }],
      maxResult: 100
    ) {
      id content createdTime createdUserId replyToId
      createdUser { id name }
      replyTo { id content createdUserId createdUser { id name } }
    }
  }`;

  const res = await graphql(gql);
  if (!res || res.status !== 'success') {
    return {
      success: false,
      code: safeText(res?.code, 'COMMENT_LIST_FAILED', 64),
      message: safeText(res?.message, '查询评论列表失败', 300),
    };
  }

  const root = extractGraphqlRoot(res);
  const rawList = Array.isArray(root.comments) ? root.comments : [];

  // 收集缺少姓名的发表人 ID，批量反查 User
  const missingUserIds = new Set<string>();
  for (const row of rawList) {
    if (!isRecord(row)) continue;
    const author = isRecord(row.createdUser) ? row.createdUser : null;
    const authorId = safeText(row.createdUserId || author?.id, '', 64);
    if (authorId && !safeText(author?.name, '', 64)) missingUserIds.add(authorId);

    const reply = isRecord(row.replyTo) ? row.replyTo : null;
    const replyAuthor = reply && isRecord(reply.createdUser) ? reply.createdUser : null;
    const replyAuthorId = safeText(reply?.createdUserId || replyAuthor?.id, '', 64);
    if (replyAuthorId && !safeText(replyAuthor?.name, '', 64)) missingUserIds.add(replyAuthorId);
  }
  const userNameMap = await lookupUserNames(missingUserIds);

  const items = rawList.filter(isRecord).map((row) => {
    const author = isRecord(row.createdUser) ? row.createdUser : null;
    const authorId = safeText(row.createdUserId || author?.id, '', 64);
    const authorName = safeText(
      author?.name || (authorId ? userNameMap.get(authorId) : ''),
      '未知用户',
      64,
    );

    const reply = isRecord(row.replyTo) ? row.replyTo : null;
    const replyAuthor = reply && isRecord(reply.createdUser) ? reply.createdUser : null;
    const replyAuthorId = safeText(reply?.createdUserId || replyAuthor?.id, '', 64);
    const replyAuthorName = safeText(
      replyAuthor?.name || (replyAuthorId ? userNameMap.get(replyAuthorId) : ''),
      '',
      64,
    );

    return {
      id: safeText(row.id, '', 64),
      content: safeText(row.content, '', 2000),
      createdTime: row.createdTime || null,
      authorId,
      authorName,
      replyToId: safeText(row.replyToId || reply?.id, '', 64),
      replyToAuthorName: replyAuthorName,
      replyToContent: safeText(reply?.content, '', 200),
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

async function handleCreate(
  objectType: string,
  objectId: string,
  rawContent: unknown,
  rawReplyToId: unknown,
) {
  const content = safeText(rawContent, '', 1000);
  const replyToId = safeText(rawReplyToId, '', 64);

  if (!content) {
    return { success: false, code: 'EMPTY_CONTENT', message: '请输入评论内容' };
  }
  if (replyToId && !SAFE_ID_RE.test(replyToId)) {
    return { success: false, code: 'INVALID_REPLY_TO_ID', message: '回复目标评论 ID 不合法' };
  }

  const recordData: Record<string, unknown> = {
    objectType,
    objectId,
    content,
    ...(replyToId ? { replyToId } : {}),
  };

  let res: JsfRestResponse<Record<string, unknown> | string>;
  try {
    res = await create<Record<string, unknown> | string>('Comment', recordData);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, code: 'COMMENT_CREATE_EXCEPTION', message: `发表评论异常：${msg}` };
  }

  if (!res || res.status !== 'success') {
    return {
      success: false,
      code: safeText(res?.code, 'COMMENT_CREATE_FAILED', 64),
      message: safeText(res?.message, '发表评论失败', 300),
    };
  }

  const created = res.data;
  const id =
    typeof created === 'string'
      ? created
      : isRecord(created)
        ? safeText(created.id, '', 64)
        : '';

  const authorId = safeText(userContext?.userId, '', 64);
  let authorName = '当前用户';
  if (authorId && SAFE_ID_RE.test(authorId)) {
    const names = await lookupUserNames(new Set([authorId]));
    authorName = names.get(authorId) || authorName;
  }

  return {
    success: true,
    item: {
      id,
      content,
      replyToId,
      authorId,
      authorName,
      createdTime: new Date().toISOString(),
    },
  };
}

export default async function main(payload: ErpCommentsPayload) {
  const action = payload?.action === 'create' ? 'create' : 'list';
  const objectType = safeText(payload?.objectType, '', 64);
  const objectId = safeText(payload?.objectId, '', 64);

  if (!objectType || !SAFE_ENTITY_RE.test(objectType)) {
    return { success: false, code: 'INVALID_OBJECT_TYPE', message: '请提供合法的业务实体名' };
  }
  if (!objectId || !SAFE_ID_RE.test(objectId)) {
    return { success: false, code: 'INVALID_OBJECT_ID', message: '请提供合法的单据 ID' };
  }

  if (action === 'create') {
    return handleCreate(objectType, objectId, payload?.content, payload?.replyToId);
  }
  return handleList(objectType, objectId);
}
