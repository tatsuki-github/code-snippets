type Segment = { id: string; revision: number; startMs: number; endMs: number; final: boolean; text: string };

export function assembleVoiceTranscript(events: readonly Segment[]) {
  const history = new Map<string, Segment>(), latest = new Map<string, Segment>();
  for (const event of events) {
    if (!event.id || !Number.isSafeInteger(event.revision) || event.revision < 1 ||
        !Number.isSafeInteger(event.startMs) || event.startMs < 0 || !Number.isSafeInteger(event.endMs) ||
        event.endMs < event.startMs || typeof event.final !== 'boolean' || typeof event.text !== 'string') {
      throw new TypeError('Invalid speech segment');
    }
    const key = JSON.stringify([event.id, event.revision]);
    const prior = history.get(key);
    if (prior && (prior.startMs !== event.startMs || prior.endMs !== event.endMs ||
        prior.final !== event.final || prior.text !== event.text)) throw new TypeError('Conflicting speech revision');
    history.set(key, event);
    if ((latest.get(event.id)?.revision ?? 0) < event.revision) latest.set(event.id, event);
  }
  return [...latest.values()].filter((row) => row.final && row.text.trim())
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs || (a.id < b.id ? -1 : 1))
    .map(({ id, startMs, endMs, text }) => ({ id, startMs, endMs, text }));
}
