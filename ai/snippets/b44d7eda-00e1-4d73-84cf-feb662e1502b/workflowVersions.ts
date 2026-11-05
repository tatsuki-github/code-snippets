export const LEGACY_AUTO_PUBLISH_BEFORE = '2026-11-01T00:00:00.000Z';
export const MAX_WORKFLOW_VERSIONS = 20;

export type WorkflowVersionEntry = {
  id: string;
  number: number;
  name: string | null;
  publishedAt: string;
  publishedBy: string;
  blobName: string;
};

export function draftWorkflowBlobName(workspaceId: string, groupId: string, projectId: string): string {
  return `${workspaceId}/${groupId}/${projectId}/workflow.json`;
}

export function versionWorkflowBlobName(
  workspaceId: string,
  groupId: string,
  projectId: string,
  versionId: string,
): string {
  return `${workspaceId}/${groupId}/${projectId}/versions/${versionId}/workflow.json`;
}

export function normalizeVersionCatalog(raw: unknown): WorkflowVersionEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: WorkflowVersionEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || !row.id) continue;
    const number = Number(row.number);
    if (!Number.isFinite(number) || number < 1) continue;
    entries.push({
      id: row.id,
      number,
      name: typeof row.name === 'string' && row.name.trim() ? row.name : null,
      publishedAt: typeof row.publishedAt === 'string' ? row.publishedAt : '',
      publishedBy: typeof row.publishedBy === 'string' ? row.publishedBy : '',
      blobName: typeof row.blobName === 'string' ? row.blobName : '',
    });
  }
  return entries.sort((a, b) => a.number - b.number);
}

export function nextVersionNumber(versions: WorkflowVersionEntry[]): number {
  if (versions.length === 0) return 1;
  return Math.max(...versions.map((v) => v.number)) + 1;
}

/** Missing createdAt is treated as legacy so old Cosmos docs keep running. */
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

export function canEditWorkflow(
  workflow: { createdBy?: string; permissions?: { editors?: string[] } },
  email: string,
): boolean {
  if (!email) return false;
  if (workflow.createdBy === email) return true;
  const editors = workflow.permissions?.editors;
  return Array.isArray(editors) && editors.includes(email);
}

export function isListedForUser(
  workflow: {
    activeVersionId?: string | null;
    createdAt?: string | null;
    createdBy?: string;
    permissions?: { editors?: string[] };
  },
  email: string,
): boolean {
  return canEditWorkflow(workflow, email) || isVisibleToPeople(workflow);
}

export function catalogAfterPurge(
  versions: WorkflowVersionEntry[],
  activeVersionId: string | null,
  max = MAX_WORKFLOW_VERSIONS,
): { kept: WorkflowVersionEntry[]; purged: WorkflowVersionEntry[] } {
  const kept = normalizeVersionCatalog(versions);
  const purged: WorkflowVersionEntry[] = [];
  while (kept.length >= max) {
    const idx = kept.findIndex((v) => v.id !== activeVersionId);
    if (idx < 0) break;
    purged.push(kept.splice(idx, 1)[0]);
  }
  return { kept, purged };
}

export function findVersion(
  versions: WorkflowVersionEntry[],
  versionId: string,
): WorkflowVersionEntry | undefined {
  return normalizeVersionCatalog(versions).find((v) => v.id === versionId);
}

/** Active (deployed) version must not be deleted. */
export function canDeleteVersion(activeVersionId: string | null, versionId: string): boolean {
  return Boolean(versionId) && versionId !== activeVersionId;
}

export type ActiveVersionSummary = {
  activeVersionNumber: number | null;
  activeVersionPublishedAt: string | null;
  activeVersionName: string | null;
};

/** Resolve deployed version metadata from a workflow doc (list/detail read path). */
export function resolveActiveVersionSummary(workflow: {
  activeVersionId?: string | null;
  versions?: unknown;
}): ActiveVersionSummary {
  const activeVersionId =
    typeof workflow.activeVersionId === 'string' && workflow.activeVersionId
      ? workflow.activeVersionId
      : null;
  if (!activeVersionId) {
    return { activeVersionNumber: null, activeVersionPublishedAt: null, activeVersionName: null };
  }
  const active = findVersion(normalizeVersionCatalog(workflow.versions), activeVersionId);
  if (!active) {
    return { activeVersionNumber: null, activeVersionPublishedAt: null, activeVersionName: null };
  }
  const publishedAt =
    typeof active.publishedAt === 'string' && active.publishedAt.trim()
      ? active.publishedAt
      : null;
  const name = typeof active.name === 'string' && active.name.trim() ? active.name.trim() : null;
  return {
    activeVersionNumber: active.number,
    activeVersionPublishedAt: publishedAt,
    activeVersionName: name,
  };
}
