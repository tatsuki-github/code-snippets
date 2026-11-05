export type GroupDocument = {
  id?: string;
  groupId: string;
  name: string;
  workspaceId: string;
  members: string[];
  limitCost?: number;
};

type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function normalizeMembers(emails: string[]): string[] {
  return emails.map((e) => e.trim()).filter((e) => e.length > 0);
}

function parseLimitCost(value: unknown): number | undefined | 'invalid' {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'invalid';
  if (value < 0) return 'invalid';
  return value;
}

export function validateGroupCreate(body: unknown): ValidationResult<GroupDocument> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'リクエストボディが不正です' };
  }
  const b = body as Record<string, unknown>;

  if (!isNonEmptyString(b.groupId)) {
    return { ok: false, error: 'groupIdは必須です' };
  }
  if (!isNonEmptyString(b.name)) {
    return { ok: false, error: 'nameは必須です' };
  }
  if (!isNonEmptyString(b.workspaceId)) {
    return { ok: false, error: 'workspaceIdは必須です' };
  }
  if (!Array.isArray(b.members)) {
    return { ok: false, error: 'membersは必須です' };
  }
  const members = normalizeMembers(b.members.filter((m): m is string => typeof m === 'string'));
  if (members.length === 0) {
    return { ok: false, error: 'membersは1件以上必要です' };
  }

  const limitCost = parseLimitCost(b.limitCost);
  if (limitCost === 'invalid') {
    return { ok: false, error: 'limitCostは0以上の数値である必要があります' };
  }

  const doc: GroupDocument = {
    groupId: b.groupId.trim(),
    name: b.name.trim(),
    workspaceId: b.workspaceId.trim(),
    members,
    ...(limitCost !== undefined ? { limitCost } : {}),
  };

  if (isNonEmptyString(b.id)) {
    doc.id = (b.id as string).trim();
  }

  return { ok: true, data: doc };
}

export function validateGroupUpdate(body: unknown): ValidationResult<Partial<GroupDocument> & { groupId: string; workspaceId: string }> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'リクエストボディが不正です' };
  }
  const b = body as Record<string, unknown>;

  if (!isNonEmptyString(b.groupId)) {
    return { ok: false, error: 'groupIdは必須です' };
  }
  if (!isNonEmptyString(b.workspaceId)) {
    return { ok: false, error: 'workspaceIdは必須です' };
  }

  const patch: Partial<GroupDocument> & { groupId: string; workspaceId: string } = {
    groupId: b.groupId.trim(),
    workspaceId: b.workspaceId.trim(),
  };

  if (b.name !== undefined) {
    if (!isNonEmptyString(b.name)) {
      return { ok: false, error: 'nameは空にできません' };
    }
    patch.name = (b.name as string).trim();
  }

  if (b.members !== undefined) {
    if (!Array.isArray(b.members)) {
      return { ok: false, error: 'membersは配列である必要があります' };
    }
    const members = normalizeMembers(b.members.filter((m): m is string => typeof m === 'string'));
    if (members.length === 0) {
      return { ok: false, error: 'membersは1件以上必要です' };
    }
    patch.members = members;
  }

  if (b.limitCost !== undefined) {
    const limitCost = parseLimitCost(b.limitCost);
    if (limitCost === 'invalid') {
      return { ok: false, error: 'limitCostは0以上の数値である必要があります' };
    }
    patch.limitCost = limitCost;
  }

  return { ok: true, data: patch };
}

export function validateGroupDelete(body: unknown): ValidationResult<{ workspaceId: string; groupId: string }> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'リクエストボディが不正です' };
  }
  const b = body as Record<string, unknown>;

  if (!isNonEmptyString(b.workspaceId)) {
    return { ok: false, error: 'workspaceIdは必須です' };
  }
  if (!isNonEmptyString(b.groupId)) {
    return { ok: false, error: 'groupIdは必須です' };
  }

  return {
    ok: true,
    data: { workspaceId: b.workspaceId.trim(), groupId: b.groupId.trim() },
  };
}
