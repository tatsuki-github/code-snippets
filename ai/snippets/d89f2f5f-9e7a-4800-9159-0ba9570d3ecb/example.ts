import { resolveAgentRoutineAccess } from './agentRoutineRevocation';

export function run(s: { required: Parameters<typeof resolveAgentRoutineAccess>[0]; connected: Parameters<typeof resolveAgentRoutineAccess>[1] }) {
  return resolveAgentRoutineAccess(s.required, s.connected);
}
