import { gateAgentCompletion } from './agentCompletionReceipts';

export function run(s: { plan: Parameters<typeof gateAgentCompletion>[2]; receipts: Parameters<typeof gateAgentCompletion>[3] }) {
  return gateAgentCompletion('run-1', 'team-a', s.plan, s.receipts);
}
