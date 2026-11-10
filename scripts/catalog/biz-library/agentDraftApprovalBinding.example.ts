import { fingerprintAgentDraft, planApprovedDraft } from './agentDraftApprovalBinding';

export async function run(s: { draft: Parameters<typeof fingerprintAgentDraft>[0]; recipient?: string }) {
  const fingerprint = await fingerprintAgentDraft(s.draft);
  const finalDraft = s.recipient ? { ...s.draft, to: [s.recipient] } : s.draft;
  const plan = await planApprovedDraft(finalDraft, { owner: s.draft.owner, fingerprint, expiresAt: 100 }, 10);
  return { draftId: plan.draftId, recipients: plan.recipients, bound: plan.deliveryId === fingerprint };
}
