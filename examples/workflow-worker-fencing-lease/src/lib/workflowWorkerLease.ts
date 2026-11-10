export type WorkflowLease = { worker: string; fence: number; expiresAt: number };
type Claim = { worker: string; now: number; ttl: number };

export function claimWorkflowLease(current: WorkflowLease | null, { worker, now, ttl }: Claim) {
  if (!worker || !Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(ttl) ||
      ttl < 1 || ttl > 900_000 || !Number.isSafeInteger(now + ttl)) throw new TypeError('Invalid workflow lease claim');
  if (current && (!current.worker || !Number.isSafeInteger(current.fence) || current.fence < 1 ||
      !Number.isSafeInteger(current.expiresAt))) throw new TypeError('Invalid persisted workflow lease');
  if (current && current.expiresAt > now) return { kind: current.worker === worker ? 'held' : 'busy', lease: current } as const;
  const fence = (current?.fence ?? 0) + 1;
  if (!Number.isSafeInteger(fence)) throw new RangeError('Workflow fence overflow');
  return { kind: 'claimed', lease: { worker, fence, expiresAt: now + ttl } } as const;
}

export function requireCurrentWorkflowLease(current: WorkflowLease, worker: string, fence: number, now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || current.worker !== worker || current.fence !== fence || now >= current.expiresAt) {
    throw new TypeError('Stale workflow worker lease');
  }
}
