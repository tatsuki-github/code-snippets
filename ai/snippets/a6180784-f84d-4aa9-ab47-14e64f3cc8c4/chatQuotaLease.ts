type Lease = { id: string; reserved: number; actual: number | null };
type Quota = { limit: number; used: number; leases: readonly Lease[] };
type Action = { kind: 'reserve'; id: string; tokens: number } | { kind: 'settle'; id: string; tokens: number };

export function updateChatQuota(quota: Quota, action: Action) {
  const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (!['reserve', 'settle'].includes(action.kind) || !natural(quota.limit) || !natural(quota.used) || !action.id || !natural(action.tokens) ||
      (action.kind === 'reserve' && action.tokens === 0)) throw new TypeError('Invalid quota update');
  const ids = new Set<string>();
  let held = 0;
  for (const lease of quota.leases) {
    if (!lease.id || ids.has(lease.id) || !natural(lease.reserved) || lease.reserved === 0 ||
        (lease.actual !== null && !natural(lease.actual))) throw new TypeError('Invalid quota lease');
    ids.add(lease.id);
    if (lease.actual === null) held += lease.reserved;
  }
  if (!natural(held)) throw new RangeError('Quota reserved total overflow');
  const prior = quota.leases.find(({ id }) => id === action.id);
  if (action.kind === 'reserve') {
    if (prior && prior.reserved !== action.tokens) throw new TypeError('Conflicting quota request');
    if (prior) return { kind: 'duplicate', quota } as const;
    if (action.tokens > quota.limit - quota.used - held) return { kind: 'limited', quota } as const;
    return { kind: 'reserved', quota: { ...quota, leases: [...quota.leases, { id: action.id, reserved: action.tokens, actual: null }] } } as const;
  }
  if (!prior || (prior.actual !== null && prior.actual !== action.tokens)) throw new TypeError('Conflicting quota settlement');
  if (prior.actual !== null) return { kind: 'duplicate', quota } as const;
  const used = quota.used + action.tokens;
  if (!natural(used)) throw new RangeError('Quota usage overflow');
  return { kind: 'settled', quota: { ...quota, used, leases: quota.leases.map((lease) => lease === prior ? { ...lease, actual: action.tokens } : lease) } } as const;
}
