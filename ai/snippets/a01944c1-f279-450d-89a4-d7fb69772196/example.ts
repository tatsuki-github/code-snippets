import { decideAgentPermission } from './agentPermissionLayers';

export function run(s: { policy: Parameters<typeof decideAgentPermission>[0]; action: Parameters<typeof decideAgentPermission>[1] }) {
  return decideAgentPermission(s.policy, s.action);
}
