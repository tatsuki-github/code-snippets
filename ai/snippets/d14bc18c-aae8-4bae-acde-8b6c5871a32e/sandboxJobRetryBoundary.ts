type Failure = 'image_unavailable' | 'infrastructure' | 'timeout' | 'application' | 'policy';
type Ledger = { state: 'not_started' | 'unknown' | 'committed'; operation: string };

export function decideSandboxRetry(failure: Failure, ledger: Ledger, attempt: number, max: number) {
  if (!['image_unavailable', 'infrastructure', 'timeout', 'application', 'policy'].includes(failure) ||
      !['not_started', 'unknown', 'committed'].includes(ledger.state) || !ledger.operation ||
      ![attempt, max].every(Number.isSafeInteger) || attempt < 1 || max < attempt) {
    throw new Error('Invalid sandbox retry state');
  }
  if (ledger.state === 'committed') return { action: 'use_receipt' };
  if (ledger.state === 'unknown') return { action: 'reconcile', operation: ledger.operation };
  if (attempt >= max || failure === 'application' || failure === 'policy') return { action: 'stop' };
  return { action: 'retry', nextAttempt: attempt + 1, operation: ledger.operation };
}
