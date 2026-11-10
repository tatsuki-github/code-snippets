type Entry = { id: string; value: string | null; misses: number; at: number };
type Observation = { id: string; value: string | null; at: number };

export function updateAssistantWatchlist(entries: Entry[], observations: Observation[], missLimit: number) {
  if (!Number.isSafeInteger(missLimit) || missLimit < 1) throw new TypeError('Invalid miss limit');
  const next = new Map(entries.map((entry) => [entry.id, entry]));
  if (next.size !== entries.length) throw new Error('Duplicate watched item');
  const changes: { id: string; from: string | null; to: string | null }[] = [];
  for (const observation of observations) {
    if (!observation.id || !Number.isSafeInteger(observation.at)) throw new TypeError('Invalid observation');
    const prior = next.get(observation.id);
    if (prior && observation.at <= prior.at) continue;
    const misses = observation.value === null ? Math.min(missLimit, (prior?.misses ?? 0) + 1) : 0;
    const value = misses > 0 && misses < missLimit ? prior?.value ?? null : observation.value;
    next.set(observation.id, { ...observation, value, misses });
    if (prior && prior.value !== value) changes.push({ id: observation.id, from: prior.value, to: value });
  }
  return { state: [...next.values()], changes };
}
