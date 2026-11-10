type Revision = { id: string; tenant: string; version: number; effectiveAt: number; removed: boolean; groups: string[] };
type Viewer = { tenant: string; groups: ReadonlySet<string>; now: number };

export function selectRagVisibleRevisions(rows: readonly Revision[], viewer: Viewer) {
  if (!viewer.tenant || !Number.isSafeInteger(viewer.now)) throw new TypeError('Invalid RAG viewer');
  const latest = new Map<string, Revision>(), identities = new Set<string>();
  for (const row of rows) {
    if (row.tenant !== viewer.tenant) continue;
    if (!row.id || !Number.isSafeInteger(row.version) || row.version < 1 ||
        !Number.isSafeInteger(row.effectiveAt) || typeof row.removed !== 'boolean' ||
        !Array.isArray(row.groups) || row.groups.some((group) => typeof group !== 'string' || !group)) throw new TypeError('Invalid RAG revision');
    const key = JSON.stringify([row.id, row.version]);
    if (identities.has(key)) throw new TypeError('Duplicate RAG revision');
    identities.add(key);
    if (row.effectiveAt > viewer.now) continue;
    const previous = latest.get(row.id);
    if (!previous || row.version > previous.version) latest.set(row.id, row);
  }
  return [...latest.values()].filter((row) => !row.removed && row.groups.some((group) => viewer.groups.has(group)))
    .map(({ id, version }) => ({ id, version }));
}
