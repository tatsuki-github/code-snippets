type Intake = { tenant: string; externalId: string; sha256: string };

export function decideDocAiIntake(previous: readonly Intake[], incoming: Intake) {
  const valid = (row: Intake) => row.tenant && row.externalId && /^[a-f0-9]{64}$/.test(row.sha256);
  if (!valid(incoming)) throw new TypeError('Invalid document intake identity');
  const seen = new Set<string>();
  let reused = false;
  let existing: Intake | undefined;
  for (const row of previous) {
    if (row.tenant !== incoming.tenant) continue;
    if (!valid(row) || seen.has(row.externalId)) throw new TypeError('Invalid document intake index');
    seen.add(row.externalId);
    if (row.externalId === incoming.externalId) existing = row;
    if (row.sha256 === incoming.sha256) reused = true;
  }
  if (existing) return { kind: existing.sha256 === incoming.sha256 ? 'duplicate' : 'review-version' } as const;
  return { kind: 'create', reuseBlob: reused } as const;
}
