type Pending = { id: string; thread: string; digest: string };
type Posted = { clientRef: string; thread: string; digest: string; platformId: string };

export function reconcileBotReply(pending: Pending, observed: readonly Posted[], exhaustive: boolean) {
  if (!pending.id || !pending.thread || !pending.digest || typeof exhaustive !== 'boolean') throw new TypeError('Invalid bot outbox item');
  const matched = new Set<string>();
  for (const row of observed) {
    if (row.clientRef !== pending.id || row.thread !== pending.thread) continue;
    if (!row.platformId || row.digest !== pending.digest) throw new TypeError('Conflicting bot outbox evidence');
    matched.add(row.platformId);
  }
  if (matched.size > 1) return { kind: 'review', duplicates: [...matched].sort() } as const;
  const id = matched.values().next().value;
  if (id) return { kind: 'confirm', platformId: id } as const;
  return { kind: exhaustive ? 'retry' : 'hold' } as const;
}
