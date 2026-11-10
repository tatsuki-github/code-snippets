type DeadLetter = { tenant: string; id: string; revision: number; redrives: number; reason: string; payloadRef: string };
type Operator = { tenant: string; revision: number; maxRedrives: number; retryableReasons: string[] };

export function planWorkflowRedrive(entry: DeadLetter, operator: Operator) {
  if (!entry.id || !entry.tenant || entry.tenant !== operator.tenant ||
      !Number.isSafeInteger(entry.revision) || entry.revision < 1 || entry.revision !== operator.revision) {
    throw new Error('Dead letter scope or revision mismatch');
  }
  if (!Number.isSafeInteger(entry.redrives) || entry.redrives < 0 ||
      !Number.isSafeInteger(operator.maxRedrives) || operator.maxRedrives < 0 || !entry.payloadRef) {
    throw new Error('Invalid dead letter record');
  }
  if (entry.redrives >= operator.maxRedrives) return { state: 'blocked', reason: 'exhausted' };
  if (!operator.retryableReasons.includes(entry.reason)) return { state: 'blocked', reason: 'manual_resolution' };
  const nextRedrive = entry.redrives + 1;
  return { state: 'ready', replay: JSON.stringify([entry.tenant, entry.id, nextRedrive]),
    payloadRef: entry.payloadRef, nextRedrive };
}
