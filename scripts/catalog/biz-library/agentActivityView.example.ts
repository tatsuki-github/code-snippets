import { listAgentActivity } from './agentActivityView';

export function run(s: { owner: string; events: Parameters<typeof listAgentActivity>[1] }) {
  return listAgentActivity(s.owner, s.events);
}
