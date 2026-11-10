type RecordState = { digest: string; lease: string; status: 'running' | 'unknown' | 'succeeded' };
type Command = { kind: 'claim'; digest: string; lease: string } |
  { kind: 'complete' | 'uncertain'; digest: string; lease: string };

export function transitionAgentEffect(current: RecordState | null, command: Command) {
  if (!['claim', 'complete', 'uncertain'].includes(command.kind) || !command.digest || !command.lease) {
    throw new TypeError('Invalid agent effect identity');
  }
  if (current && current.digest !== command.digest) throw new TypeError('Conflicting agent effect arguments');
  if (command.kind === 'claim') {
    if (!current) return { decision: 'execute', state: { digest: command.digest, lease: command.lease, status: 'running' } } as const;
    return { decision: current.status === 'succeeded' ? 'reuse' : 'hold', state: current } as const;
  }
  if (!current || current.status !== 'running' || current.lease !== command.lease) throw new TypeError('Stale agent effect lease');
  const status = command.kind === 'complete' ? 'succeeded' : 'unknown';
  return { decision: 'record', state: { ...current, status } } as const;
}
