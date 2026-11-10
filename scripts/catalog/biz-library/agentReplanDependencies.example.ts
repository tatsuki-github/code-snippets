import { planAgentDependencyRefresh } from './agentReplanDependencies';

export function run(s: { steps: Parameters<typeof planAgentDependencyRefresh>[0]; changed: string[]; complete: string[] }) {
  return planAgentDependencyRefresh(s.steps, s.changed, s.complete);
}
