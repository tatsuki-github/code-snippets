export const CONTACT_PENDING_ISSUE_TTL_MS = 60 * 60 * 1000;

export type ContactPendingIssueRecord = {
  issueKey: string;
  summary: string;
  description: string;
  status: { id: number; name: string };
  priority: { id: number; name: string };
  created: string;
  updated: string;
  id?: number;
};

type StoredContactPendingPayload = {
  savedAtMs: number;
  issue: ContactPendingIssueRecord;
};

export function buildContactPendingStorageKey(
  workspaceId: string,
  userEmail: string,
): string {
  return `contactPendingIssue:${workspaceId}:${userEmail}`;
}

function isNonEmpty(value: string | undefined | null): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseStoredPayload(raw: string): StoredContactPendingPayload | null {
  try {
    const parsed = JSON.parse(raw) as StoredContactPendingPayload;
    if (
      typeof parsed?.savedAtMs !== 'number' ||
      !parsed.issue ||
      typeof parsed.issue.issueKey !== 'string' ||
      parsed.issue.issueKey.trim().length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveContactPendingIssue(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
  issue: ContactPendingIssueRecord,
  nowMs: number = Date.now(),
): void {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail) || !isNonEmpty(issue.issueKey)) {
    return;
  }
  const payload: StoredContactPendingPayload = {
    savedAtMs: nowMs,
    issue,
  };
  storage.setItem(
    buildContactPendingStorageKey(workspaceId.trim(), userEmail.trim()),
    JSON.stringify(payload),
  );
}

export function readContactPendingIssue(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
  nowMs: number = Date.now(),
): ContactPendingIssueRecord | null {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail)) {
    return null;
  }
  const key = buildContactPendingStorageKey(workspaceId.trim(), userEmail.trim());
  const raw = storage.getItem(key);
  if (!raw) {
    return null;
  }
  const payload = parseStoredPayload(raw);
  if (!payload) {
    storage.removeItem(key);
    return null;
  }
  if (nowMs - payload.savedAtMs > CONTACT_PENDING_ISSUE_TTL_MS) {
    storage.removeItem(key);
    return null;
  }
  return payload.issue;
}

export function clearContactPendingIssue(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
): void {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail)) {
    return;
  }
  storage.removeItem(buildContactPendingStorageKey(workspaceId.trim(), userEmail.trim()));
}
