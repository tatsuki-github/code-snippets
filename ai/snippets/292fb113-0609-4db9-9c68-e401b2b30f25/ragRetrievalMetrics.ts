type EvalCase = { id: string; relevant: string[]; retrieved: string[] };

export function measureRagRetrieval(cases: readonly EvalCase[], k: number) {
  if (!Number.isSafeInteger(k) || k < 1) throw new RangeError('Invalid retrieval cutoff');
  let recall = 0, reciprocal = 0, evaluated = 0;
  const ids = new Set<string>();
  for (const row of cases) {
    if (!row.id || ids.has(row.id) || new Set(row.relevant).size !== row.relevant.length ||
        new Set(row.retrieved).size !== row.retrieved.length) throw new TypeError('Invalid retrieval eval case');
    ids.add(row.id);
    if (!row.relevant.length) continue;
    const relevant = new Set(row.relevant);
    const results = row.retrieved.slice(0, k);
    const rank = results.findIndex((id) => relevant.has(id));
    recall += results.filter((id) => relevant.has(id)).length / relevant.size;
    reciprocal += rank === -1 ? 0 : 1 / (rank + 1);
    evaluated++;
  }
  return { evaluated, skipped: cases.length - evaluated, recall: evaluated ? recall / evaluated : null,
    mrr: evaluated ? reciprocal / evaluated : null };
}
