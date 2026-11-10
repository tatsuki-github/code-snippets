type Entry = { seq: number; id: string; topic: string };

export function prepareAssistantDigest(scope: string, after: number, through: number, entries: Entry[]) {
  if (!scope || !Number.isSafeInteger(after) || !Number.isSafeInteger(through) || after < 0 || through <= after) {
    throw new RangeError('Invalid digest checkpoint');
  }
  const bySequence = new Map<number, Entry>();
  for (const entry of entries) {
    if (!entry.id || !entry.topic || !Number.isSafeInteger(entry.seq) || entry.seq < 1) throw new Error('Invalid digest entry');
    if (entry.seq <= after || entry.seq > through) continue;
    const prior = bySequence.get(entry.seq);
    if (prior && (prior.id !== entry.id || prior.topic !== entry.topic)) throw new Error('Conflicting digest sequence');
    bySequence.set(entry.seq, entry);
  }
  if (bySequence.size !== through - after) throw new Error('Incomplete digest window');
  const unique = new Map<string, string>();
  for (const entry of [...bySequence.values()].sort((a, b) => a.seq - b.seq)) unique.set(entry.id, entry.topic);
  return { delivery: JSON.stringify([scope, after, through]), checkpoint: through,
    items: [...unique].map(([id, topic]) => ({ id, topic })) };
}
