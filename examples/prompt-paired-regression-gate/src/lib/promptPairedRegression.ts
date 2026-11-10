type Result = { id: string; passed: boolean };

export function comparePromptRevisions(baseline: readonly Result[], candidate: readonly Result[], critical: ReadonlySet<string>) {
  const index = (rows: readonly Result[]) => {
    const map = new Map<string, boolean>();
    for (const row of rows) {
      if (!row.id || map.has(row.id) || typeof row.passed !== 'boolean') throw new TypeError('Invalid prompt eval result');
      map.set(row.id, row.passed);
    }
    return map;
  };
  const prior = index(baseline), next = index(candidate);
  if (!prior.size || prior.size !== next.size || [...prior.keys()].some((id) => !next.has(id)) ||
      [...critical].some((id) => !prior.has(id))) throw new TypeError('Prompt eval case sets differ');
  const gained: string[] = [], regressed: string[] = [], criticalFailures: string[] = [];
  for (const [id, old] of prior) {
    const value = next.get(id);
    if (old && !value) regressed.push(id);
    if (!old && value) gained.push(id);
    if (!value && critical.has(id)) criticalFailures.push(id);
  }
  return { gained, regressed, criticalFailures, ok: criticalFailures.length === 0 && gained.length >= regressed.length };
}
