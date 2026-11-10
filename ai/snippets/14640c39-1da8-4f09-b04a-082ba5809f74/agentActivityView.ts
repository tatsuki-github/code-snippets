type Phase = 'waiting_approval' | 'running' | 'succeeded' | 'failed';
type Event = { owner: string; run: string; generation: number; seq: number; phase: Phase };

export function listAgentActivity(owner: string, events: Event[]) {
  if (!owner) throw new Error('Missing activity owner');
  const latest = new Map<string, Event>();
  for (const event of events) {
    if (event.owner !== owner) continue;
    const { run, generation, seq, phase } = event;
    if (!run || !Number.isSafeInteger(generation) || generation < 1 || !Number.isSafeInteger(seq) || seq < 1 ||
        !['waiting_approval', 'running', 'succeeded', 'failed'].includes(phase)) throw new Error('Invalid activity event');
    const prior = latest.get(run);
    if (!prior || generation > prior.generation || generation === prior.generation && seq > prior.seq) {
      latest.set(run, { owner, run, generation, seq, phase });
    } else if (generation === prior.generation && seq === prior.seq && phase !== prior.phase) {
      throw new Error('Conflicting activity event');
    }
  }
  return [...latest.values()].sort((a, b) => b.seq - a.seq).map(({ run, generation, phase }) => ({
    run, generation, phase, canReview: phase === 'waiting_approval',
  }));
}
