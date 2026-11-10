type Inbound = { id: string; at: number; text: string };

export function coalesceBotInbound(messages: readonly Inbound[], watermark: number, quietMs: number) {
  if (!Number.isSafeInteger(watermark) || !Number.isSafeInteger(quietMs) || quietMs < 1 ||
      quietMs > 60_000 || messages.length > 100) throw new TypeError('Invalid bot inbound window');
  const byId = new Map<string, Inbound>();
  for (const row of messages) {
    const prior = byId.get(row.id);
    if (!row.id || !Number.isSafeInteger(row.at) || row.at > watermark ||
        typeof row.text !== 'string' || !row.text.trim() || row.text.length > 2000 ||
        (prior && (prior.at !== row.at || prior.text !== row.text))) throw new TypeError('Invalid bot inbound message');
    byId.set(row.id, row);
  }
  const sorted = [...byId.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const first = sorted[0];
  if (!first) return { kind: 'empty' } as const;
  const batch = [first];
  for (const row of sorted.slice(1)) {
    if (row.at - batch.at(-1)!.at >= quietMs) break;
    batch.push(row);
  }
  const due = batch.at(-1)!.at + quietMs;
  if (!Number.isSafeInteger(due)) throw new RangeError('Bot inbound deadline overflow');
  if (watermark < due) return { kind: 'waiting', due } as const;
  return { kind: 'ready', ids: batch.map(({ id }) => id), text: batch.map(({ text }) => text).join('\n') } as const;
}
