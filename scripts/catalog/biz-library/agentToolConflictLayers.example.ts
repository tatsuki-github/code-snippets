import { scheduleAgentToolLayers } from './agentToolConflictLayers';

export function run(s: { calls: Parameters<typeof scheduleAgentToolLayers>[0] }) {
  return scheduleAgentToolLayers(s.calls);
}
