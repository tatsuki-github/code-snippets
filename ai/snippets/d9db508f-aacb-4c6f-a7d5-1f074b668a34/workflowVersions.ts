export const LEGACY_AUTO_PUBLISH_BEFORE = '2026-11-01T00:00:00.000Z';

export function isLegacyWorkflowCreatedAt(createdAt: string | undefined | null): boolean {
  if (!createdAt) return true;
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return true;
  return t < Date.parse(LEGACY_AUTO_PUBLISH_BEFORE);
}

export function isVisibleToPeople(project: {
  activeVersionId?: string | null;
  createdAt?: string | null;
}): boolean {
  if (typeof project.activeVersionId === 'string' && project.activeVersionId) return true;
  return isLegacyWorkflowCreatedAt(project.createdAt);
}

export function canEditListedWorkflow(
  project: { createdBy?: string; permissions?: { editors?: string[] } | unknown },
  email: string,
): boolean {
  if (!email) return false;
  if (project.createdBy === email) return true;
  const editors = (project.permissions as { editors?: string[] } | undefined)?.editors;
  return Array.isArray(editors) && editors.includes(email);
}

export function isListedForUser(
  project: {
    activeVersionId?: string | null;
    createdAt?: string | null;
    createdBy?: string;
    permissions?: { editors?: string[] } | unknown;
  },
  email: string,
): boolean {
  return canEditListedWorkflow(project, email) || isVisibleToPeople(project);
}
