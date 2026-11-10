type Policy = { maxAttempts: number; baseMs: number; maxDelayMs: number; deadline: number };

export function planWorkflowHttpRetry(status: number, retryAfter: string | null, attempt: number, now: number, policy: Policy) {
  if (![status, attempt, now, policy.maxAttempts, policy.baseMs, policy.maxDelayMs, policy.deadline].every(Number.isSafeInteger) ||
      status < 100 || status > 599 || attempt < 1 || now < 0 || policy.maxAttempts < 1 || policy.maxAttempts > 10 ||
      policy.baseMs < 1 || policy.maxDelayMs < policy.baseMs) throw new TypeError('Invalid workflow retry policy');
  if (![429, 502, 503, 504].includes(status) || attempt >= policy.maxAttempts) return { kind: 'stop', reason: 'not-retryable' } as const;
  const header = retryAfter?.trim() ?? '';
  const requested = /^\d+$/.test(header) ? Number(header) * 1000 :
    /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(header) ? Date.parse(header) - now : 0;
  const delay = Math.max(Math.min(policy.maxDelayMs, policy.baseMs * 2 ** (attempt - 1)), Number.isNaN(requested) ? 0 : requested);
  if (!Number.isSafeInteger(now + delay) || now + delay >= policy.deadline) return { kind: 'stop', reason: 'deadline' } as const;
  return { kind: 'retry', at: now + delay } as const;
}
