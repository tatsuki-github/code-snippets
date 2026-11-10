import { decideWorkflowApproval } from './workflowApprovalQuorum';

export function run(s: { policy: Parameters<typeof decideWorkflowApproval>[0]; approvers: Parameters<typeof decideWorkflowApproval>[1]; votes: Parameters<typeof decideWorkflowApproval>[2]; now: number }) {
  return decideWorkflowApproval(s.policy, s.approvers, s.votes, s.now);
}
