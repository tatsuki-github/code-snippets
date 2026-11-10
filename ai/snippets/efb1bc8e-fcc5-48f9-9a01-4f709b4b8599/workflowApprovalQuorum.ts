type Approver = { id: string; role: string };
type Vote = { actor: string; digest: string; decision: 'approve' | 'reject'; at: number };
type Policy = { requester: string; digest: string; deadline: number; required: Record<string, number> };

export function decideWorkflowApproval(policy: Policy, approvers: readonly Approver[], votes: readonly Vote[], now: number) {
  const rules = Object.entries(policy.required);
  if (!policy.requester || !policy.digest || !rules.length || !Number.isSafeInteger(now) || !Number.isSafeInteger(policy.deadline) ||
      rules.some(([role, count]) => !role || !Number.isSafeInteger(count) || count < 1)) throw new TypeError('Invalid workflow approval policy');
  const roles = new Map(approvers.map(({ id, role }) => [id, role]));
  if (roles.size !== approvers.length) throw new TypeError('Duplicate workflow approver');
  const seen = new Map<string, Vote>(), counts = new Map<string, number>();
  let rejected = false;
  for (const vote of votes) {
    if (vote.digest !== policy.digest) continue;
    const role = roles.get(vote.actor);
    if (!role || vote.actor === policy.requester || !Object.hasOwn(policy.required, role) ||
        !Number.isSafeInteger(vote.at) || vote.at > now || !['approve', 'reject'].includes(vote.decision)) {
      throw new TypeError('Unauthorized or invalid workflow vote');
    }
    if (vote.at >= policy.deadline) continue;
    const prior = seen.get(vote.actor);
    if (prior && (prior.decision !== vote.decision || prior.at !== vote.at)) throw new TypeError('Conflicting workflow vote');
    if (prior) continue;
    seen.set(vote.actor, vote);
    if (vote.decision === 'reject') rejected = true;
    else counts.set(role, (counts.get(role) ?? 0) + 1);
  }
  const missing = rules.flatMap(([role, needed]) => needed > (counts.get(role) ?? 0) ? [role] : []);
  return { state: rejected ? 'rejected' : !missing.length ? 'approved' : now >= policy.deadline ? 'expired' : 'waiting', missing };
}
