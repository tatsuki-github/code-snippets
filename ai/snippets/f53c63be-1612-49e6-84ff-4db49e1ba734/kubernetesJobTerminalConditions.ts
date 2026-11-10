type Condition = { type: string; status: 'True' | 'False' | 'Unknown'; reason?: string };

export function classifyKubernetesJob(conditions: Condition[], active: number) {
  if (!Number.isSafeInteger(active) || active < 0 || conditions.some(({ status }) => !['True', 'False', 'Unknown'].includes(status))) {
    throw new Error('Invalid Job conditions');
  }
  const byType = new Map(conditions.filter((item) => item.status === 'True').map((item) => [item.type, item]));
  if (byType.has('Complete') && byType.has('Failed')) throw new Error('Conflicting Job terminal conditions');
  if (active > 0 || (!byType.has('Complete') && !byType.has('Failed'))) {
    return { state: byType.has('FailureTarget') || byType.has('SuccessCriteriaMet') ? 'draining' : 'pending', collect: false };
  }
  return byType.has('Complete') ? { state: 'succeeded', collect: true } :
    { state: 'failed', collect: false, reason: byType.get('Failed')?.reason ?? null };
}
