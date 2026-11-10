import { applyJsonMergePatch, type JsonValue } from './jsonMergePatch';

type Draft = { id: string; revision: number; data: { [key: string]: JsonValue } };

export function applyWorkflowHumanCorrection(draft: Draft, revision: number, patch: Record<string, string | null>, allowed: ReadonlySet<string>) {
  if (!draft.id || !Number.isSafeInteger(draft.revision) || draft.revision < 1 ||
      draft.revision !== revision || !Number.isSafeInteger(revision + 1)) throw new TypeError('Stale workflow draft');
  const changes = Object.entries(patch);
  if (!changes.length || changes.some(([key, value]) => !allowed.has(key) || !/^[a-z][a-z0-9_-]{0,63}$/.test(key) ||
      (value !== null && (typeof value !== 'string' || !value.trim() || value.length > 1000)))) {
    throw new TypeError('Invalid workflow correction');
  }
  return { data: applyJsonMergePatch(draft.data, patch), revision: revision + 1, resumeKey: JSON.stringify([draft.id, revision + 1]) };
}
