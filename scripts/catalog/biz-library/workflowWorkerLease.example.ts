import { claimWorkflowLease, requireCurrentWorkflowLease, type WorkflowLease } from './workflowWorkerLease';

export function run(s: { prior: WorkflowLease; claim: Parameters<typeof claimWorkflowLease>[1]; finishAs: string; finishFence: number }) {
  const result = claimWorkflowLease(s.prior, s.claim);
  requireCurrentWorkflowLease(result.lease, s.finishAs, s.finishFence, s.claim.now);
  return result;
}
