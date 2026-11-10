type State = 'submitted' | 'working' | 'input-required' | 'auth-required' | 'completed' | 'failed' | 'canceled' | 'rejected';
export type TaskUpdate = { id: string; context: string; state: State; seq: number };

const terminal = new Set<State>(['completed', 'failed', 'canceled', 'rejected']);
const states = new Set<State>(['submitted', 'working', 'input-required', 'auth-required', ...terminal]);

export function applyA2ATaskUpdate(current: TaskUpdate | null, next: TaskUpdate): TaskUpdate {
  if (!next.id || !next.context || !states.has(next.state) || !Number.isSafeInteger(next.seq) || next.seq < 1) {
    throw new TypeError('Invalid A2A task update');
  }
  if (!current) {
    if (next.seq !== 1) throw new TypeError('Missing first A2A task update');
    return next;
  }
  if (current.id !== next.id || current.context !== next.context) throw new TypeError('Mismatched A2A task identity');
  if (next.seq === current.seq && next.state === current.state) return current;
  if (next.seq !== current.seq + 1 || terminal.has(current.state) || next.state === 'submitted' ||
      (next.state === 'rejected' && current.state !== 'submitted')) throw new TypeError('Invalid A2A task transition');
  return next;
}
