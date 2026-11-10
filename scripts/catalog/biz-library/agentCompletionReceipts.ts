type Requirement = { id: string; digest: string };
type Receipt = Requirement & { run: string; tenant: string; status: 'confirmed' | 'failed' | 'unknown' };

export function gateAgentCompletion(run: string, tenant: string, expected: readonly Requirement[], receipts: readonly Receipt[]) {
  const plan = new Map(expected.map(({ id, digest }) => [id, digest]));
  if (!run || !tenant || !plan.size || plan.size !== expected.length || expected.some(({ id, digest }) => !id || !digest)) {
    throw new TypeError('Invalid agent completion plan');
  }
  const observed = new Map<string, Receipt['status']>();
  for (const row of receipts) {
    if (row.run !== run || row.tenant !== tenant) continue;
    if (!plan.has(row.id) || plan.get(row.id) !== row.digest || !['confirmed', 'failed', 'unknown'].includes(row.status) ||
        (observed.has(row.id) && observed.get(row.id) !== row.status)) throw new TypeError('Conflicting agent receipt');
    observed.set(row.id, row.status);
  }
  const missing = expected.filter(({ id }) => observed.get(id) !== 'confirmed').map(({ id }) => id);
  return { complete: missing.length === 0, missing };
}
