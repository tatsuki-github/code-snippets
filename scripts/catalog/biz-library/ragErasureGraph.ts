type Asset = { id: string; tenant: string; kind: 'source' | 'chunk' | 'embedding' | 'answer-cache'; parents: string[] };

export function planRagErasure(inventory: { complete: boolean; rows: Asset[] }, tenant: string, sourceId: string) {
  if (inventory.complete !== true || !tenant || !sourceId) throw new TypeError('Incomplete RAG erasure inventory');
  const scope = new Map<string, Asset>(), children = new Map<string, string[]>();
  for (const row of inventory.rows) {
    if (row.tenant !== tenant) continue;
    if (!row.id || scope.has(row.id) || !['source', 'chunk', 'embedding', 'answer-cache'].includes(row.kind) ||
        !Array.isArray(row.parents) || (row.kind === 'source') !== (row.parents.length === 0)) throw new TypeError('Invalid RAG lineage');
    scope.set(row.id, row);
  }
  if (scope.get(sourceId)?.kind !== 'source') throw new TypeError('Unknown RAG source');
  for (const row of scope.values()) {
    for (const parent of row.parents) {
      if (parent === row.id || !scope.has(parent)) throw new TypeError('Incomplete RAG lineage');
      const entries = children.get(parent) ?? [];
      entries.push(row.id);
      children.set(parent, entries);
    }
  }
  const selected = new Set([sourceId]);
  for (const id of selected) for (const child of children.get(id) ?? []) selected.add(child);
  return [...selected].sort().map((id) => ({ id, kind: scope.get(id)!.kind }));
}
