type Ranking = { weight: number; ids: string[] };

export function fuseRagRankings(rankings: readonly Ranking[], limit: number, k = 60) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isFinite(k) || k < 1) throw new RangeError('Invalid rank fusion settings');
  const scores = new Map<string, number>();
  for (const { ids, weight } of rankings) {
    if (!Number.isFinite(weight) || weight <= 0 || new Set(ids).size !== ids.length) throw new TypeError('Invalid ranking list');
    for (const [index, id] of ids.entries()) {
      if (typeof id !== 'string' || !id) throw new TypeError('Invalid ranking ID');
      const score = (scores.get(id) ?? 0) + weight / (k + index + 1);
      if (!Number.isFinite(score)) throw new RangeError('Rank score overflow');
      scores.set(id, score);
    }
  }
  return [...scores].map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, limit);
}
