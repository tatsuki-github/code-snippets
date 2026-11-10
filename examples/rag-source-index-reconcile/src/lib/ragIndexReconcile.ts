type Entry = { id: string; textDigest: string; aclDigest: string; revision: number };

export function reconcileRagIndex(previous: readonly Entry[], snapshot: { complete: boolean; documents: Entry[] }) {
  if (snapshot.complete !== true) throw new TypeError('Incomplete RAG inventory');
  const index = (items: readonly Entry[]) => {
    const map = new Map<string, Entry>();
    for (const row of items) {
      if (!row.id || !row.textDigest || !row.aclDigest || !Number.isSafeInteger(row.revision) ||
          row.revision < 1 || map.has(row.id)) throw new TypeError('Invalid RAG inventory item');
      map.set(row.id, row);
    }
    return map;
  };
  const old = index(previous), next = index(snapshot.documents);
  const embed: string[] = [], metadata: string[] = [];
  for (const [id, row] of next) {
    const prior = old.get(id);
    if (prior && (prior.revision > row.revision ||
        (prior.revision === row.revision && (prior.textDigest !== row.textDigest || prior.aclDigest !== row.aclDigest)))) {
      throw new TypeError('Nonmonotonic RAG inventory revision');
    }
    if (!prior || prior.textDigest !== row.textDigest) embed.push(id);
    else if (prior.aclDigest !== row.aclDigest || prior.revision !== row.revision) metadata.push(id);
  }
  return { embed, metadata, remove: [...old.keys()].filter((id) => !next.has(id)) };
}
