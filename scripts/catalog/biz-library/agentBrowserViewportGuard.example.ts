import { planAgentViewportClick } from './agentBrowserViewportGuard';

export function run(s: { observed: Parameters<typeof planAgentViewportClick>[0]; current: Parameters<typeof planAgentViewportClick>[1]; point: Parameters<typeof planAgentViewportClick>[2] }) {
  return planAgentViewportClick(s.observed, s.current, s.point);
}
