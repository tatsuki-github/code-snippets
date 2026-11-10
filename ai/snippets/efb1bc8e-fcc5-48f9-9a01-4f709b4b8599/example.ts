import { simulateResearchBrief } from './workflowResearchBriefApproval';

export function run(s: Parameters<typeof simulateResearchBrief>[0] & { votes: { actor: string; decision: 'approve' | 'reject'; at: number }[] }) {
  return simulateResearchBrief(s, async (sources) => '調査結果 ' + sources.join(', '),
    async (digest) => s.votes.map((vote) => ({ ...vote, digest })));
}
