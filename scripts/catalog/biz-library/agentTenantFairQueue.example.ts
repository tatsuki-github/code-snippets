import { pickAgentJobs } from './agentTenantFairQueue';

export function run(s: { tenants: Parameters<typeof pickAgentJobs>[0]; jobs: Parameters<typeof pickAgentJobs>[1]; cursor: string | null; capacity: number; now: number }) {
  return pickAgentJobs(s.tenants, s.jobs, s.cursor, s.capacity, s.now);
}
