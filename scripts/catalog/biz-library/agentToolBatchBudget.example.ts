import { planAgentToolBatch } from './agentToolBatchBudget';

export function run(s: { calls: Parameters<typeof planAgentToolBatch>[0]; costs: Parameters<typeof planAgentToolBatch>[1]; budget: Parameters<typeof planAgentToolBatch>[2] }) {
  return planAgentToolBatch(s.calls, s.costs, s.budget);
}
