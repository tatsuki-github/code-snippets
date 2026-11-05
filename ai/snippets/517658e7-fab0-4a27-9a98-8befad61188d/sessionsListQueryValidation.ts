/** Cosmos SQL の識別子として安全なセッションドキュメントフィールド名 */
const SESSION_FILTER_FIELD_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/**
 * GET /api/sessions の「その他クエリパラメータ」で使えるフィールドの allowlist。
 * workspaceId / userEmail / groupId 等は別経路で処理する。
 */
export const SESSION_LIST_DYNAMIC_FILTER_ALLOWLIST = [
  'vectorStoreId',
  'japaneseFont',
  'temperature',
  'id',
  'createdAt',
  'updatedAt',
] as const;

export type SessionListFilterFieldName = (typeof SESSION_LIST_DYNAMIC_FILTER_ALLOWLIST)[number];

export type SessionListFilterFieldValidationResult =
  | { ok: true; field: SessionListFilterFieldName }
  | { ok: false; error: string };

/**
 * 動的フィルタ用の固定 SQL 断片。
 * フィールド名をクエリ文字列へ補間せず、リテラル断片のみを連結する（SQLi / 静的解析対策）。
 */
const SESSION_LIST_DYNAMIC_FILTER_SQL: Record<
  SessionListFilterFieldName,
  { paramName: string; equality: string; notEmpty: string }
> = {
  vectorStoreId: {
    paramName: '@vectorStoreId',
    equality: ' AND c.vectorStoreId = @vectorStoreId',
    notEmpty:
      " AND IS_DEFINED(c.vectorStoreId) AND c.vectorStoreId != null AND c.vectorStoreId != ''",
  },
  japaneseFont: {
    paramName: '@japaneseFont',
    equality: ' AND c.japaneseFont = @japaneseFont',
    notEmpty:
      " AND IS_DEFINED(c.japaneseFont) AND c.japaneseFont != null AND c.japaneseFont != ''",
  },
  temperature: {
    paramName: '@temperature',
    equality: ' AND c.temperature = @temperature',
    notEmpty:
      " AND IS_DEFINED(c.temperature) AND c.temperature != null AND c.temperature != ''",
  },
  id: {
    paramName: '@id',
    equality: ' AND c.id = @id',
    notEmpty: " AND IS_DEFINED(c.id) AND c.id != null AND c.id != ''",
  },
  createdAt: {
    paramName: '@createdAt',
    equality: ' AND c.createdAt = @createdAt',
    notEmpty:
      " AND IS_DEFINED(c.createdAt) AND c.createdAt != null AND c.createdAt != ''",
  },
  updatedAt: {
    paramName: '@updatedAt',
    equality: ' AND c.updatedAt = @updatedAt',
    notEmpty:
      " AND IS_DEFINED(c.updatedAt) AND c.updatedAt != null AND c.updatedAt != ''",
  },
};

export function validateSessionListFilterFieldName(
  field: string | undefined | null,
): SessionListFilterFieldValidationResult {
  if (field == null || typeof field !== 'string' || field.trim() === '') {
    return { ok: false, error: 'フィルタフィールドが無効です' };
  }
  const trimmed = field.trim();
  if (!SESSION_FILTER_FIELD_PATTERN.test(trimmed)) {
    return { ok: false, error: 'フィルタフィールドの形式が無効です' };
  }
  if (!(SESSION_LIST_DYNAMIC_FILTER_ALLOWLIST as readonly string[]).includes(trimmed)) {
    return { ok: false, error: '許可されていないフィルタフィールドです' };
  }
  return { ok: true, field: trimmed as SessionListFilterFieldName };
}

export function normalizeSessionListFilterQueryValue(
  value: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value === 'string') {
    return { ok: true, value };
  }
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') {
    return { ok: true, value: value[0] };
  }
  return { ok: false, error: 'フィルタ値が無効です' };
}

export function appendSessionListDynamicFilterToQuery(
  queryText: string,
  field: SessionListFilterFieldName,
  value: string,
  parameters: Array<{ name: string; value: unknown }>,
): string {
  const fragment = SESSION_LIST_DYNAMIC_FILTER_SQL[field];
  if (value === 'NOT_EMPTY') {
    return `${queryText}${fragment.notEmpty}`;
  }
  parameters.push({ name: fragment.paramName, value });
  return `${queryText}${fragment.equality}`;
}
