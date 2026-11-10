type Status = { Status: 'created' | 'running' | 'exited' | 'dead'; ExitCode: number; OOMKilled: boolean; Error: string };

export function classifyDockerJob(state: Status, cancelled: boolean) {
  if (!['created', 'running', 'exited', 'dead'].includes(state.Status) || !Number.isSafeInteger(state.ExitCode) ||
      state.ExitCode < 0 || state.ExitCode > 255 || typeof state.OOMKilled !== 'boolean' ||
      typeof state.Error !== 'string' || typeof cancelled !== 'boolean') throw new Error('Invalid Docker job state');
  if (state.Status === 'running') return { result: 'running' };
  if (cancelled) return { result: 'cancelled' };
  if (state.OOMKilled) return { result: 'out_of_memory' };
  if (state.Error || state.Status === 'dead') return { result: 'runtime_error' };
  if (state.Status === 'created') return { result: 'pending' };
  return { result: state.ExitCode === 0 ? 'succeeded' : 'application_error', code: state.ExitCode };
}
