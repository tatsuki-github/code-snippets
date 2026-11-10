type Probe = { session: string; seq: number; ok: boolean };

export function sandboxPreviewReady(session: string, probes: Probe[], consecutive: number) {
  if (!session || !Number.isSafeInteger(consecutive) || consecutive < 1) throw new Error('Invalid readiness threshold');
  const relevant = probes.filter((probe) => probe.session === session).sort((a, b) => a.seq - b.seq);
  let streak = 0;
  let previous: Probe | undefined;
  for (const probe of relevant) {
    if (!Number.isSafeInteger(probe.seq) || probe.seq < 1 || typeof probe.ok !== 'boolean') throw new Error('Invalid readiness probe');
    if (probe.seq === previous?.seq) {
      if (probe.ok !== previous.ok) throw new Error('Conflicting readiness probe');
      continue;
    }
    streak = probe.ok ? (previous?.seq === probe.seq - 1 ? streak + 1 : 1) : 0;
    previous = probe;
  }
  return { ready: streak >= consecutive, consecutive: streak };
}
