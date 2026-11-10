type Item = { id: string; attempt: number; status: 'success' | 'retry' | 'failure'; result?: string };

export function joinWorkflowItems(expected: readonly string[], history: readonly Item[]) {
  const allowed = new Set(expected);
  if (allowed.size !== expected.length || expected.some((id) => !id) || !expected.length) throw new TypeError('Invalid workflow item list');
  const latest = new Map<string, Item>(), events = new Map<string, Item>();
  for (const row of history) {
    if (!allowed.has(row.id) || !Number.isSafeInteger(row.attempt) || row.attempt < 1 ||
        !['success', 'retry', 'failure'].includes(row.status) || (row.status === 'success' && typeof row.result !== 'string')) {
      throw new TypeError('Invalid workflow item result');
    }
    const key = JSON.stringify([row.id, row.attempt]);
    const prior = events.get(key);
    if (prior && (prior.status !== row.status || prior.result !== row.result)) throw new TypeError('Conflicting workflow item attempt');
    events.set(key, row);
    if (row.attempt > (latest.get(row.id)?.attempt ?? 0)) latest.set(row.id, row);
  }
  const results = expected.map((id) => {
    const item = latest.get(id);
    return { id, status: item?.status ?? 'pending', ...(item?.status === 'success' ? { result: item.result } : {}) };
  });
  return { ready: results.every(({ status }) => status === 'success' || status === 'failure'), results };
}
