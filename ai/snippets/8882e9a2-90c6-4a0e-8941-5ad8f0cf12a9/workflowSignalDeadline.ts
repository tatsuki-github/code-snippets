type Wait = { id: string; correlation: string; openedAt: number; deadline: number };
type Signal = { id: string; wait: string; correlation: string; receivedAt: number; digest: string };

export function settleWorkflowSignal(wait: Wait, events: readonly Signal[], watermark: number) {
  if (!wait.id || !wait.correlation || ![wait.openedAt, wait.deadline, watermark].every(Number.isSafeInteger) ||
      wait.deadline <= wait.openedAt || watermark < wait.openedAt) throw new TypeError('Invalid workflow wait window');
  const byId = new Map<string, Signal>();
  for (const signal of events) {
    if (signal.wait !== wait.id || signal.correlation !== wait.correlation) continue;
    if (!signal.id || !signal.digest || !Number.isSafeInteger(signal.receivedAt)) throw new TypeError('Invalid workflow signal');
    const prior = byId.get(signal.id);
    if (prior && (prior.digest !== signal.digest || prior.receivedAt !== signal.receivedAt)) {
      throw new TypeError('Conflicting workflow signal');
    }
    byId.set(signal.id, signal);
  }
  const first = [...byId.values()].filter(({ receivedAt }) => receivedAt >= wait.openedAt &&
    receivedAt < wait.deadline && receivedAt <= watermark)
    .sort((a, b) => a.receivedAt - b.receivedAt || (a.id < b.id ? -1 : 1))[0];
  if (first) return { kind: 'received', id: first.id, digest: first.digest } as const;
  return { kind: watermark >= wait.deadline ? 'timeout' : 'waiting' } as const;
}
