import { initialRuns, markStarted, onFinished, runStatus } from './workflowDag';
import { reviewResearchEvidence } from './assistantResearchEvidence';
import { decideWorkflowApproval } from './workflowApprovalQuorum';

type Input = {
  runId: string; owner: string; now: number; deadline: number; claim: string; target: string; transientFailure: boolean;
  evidence: Parameters<typeof reviewResearchEvidence>[1];
  approvers: Parameters<typeof decideWorkflowApproval>[1];
};

export async function simulateResearchBrief(
  input: Input,
  draft: (sources: readonly string[]) => Promise<string>,
  receiveVotes: (digest: string) => Promise<Parameters<typeof decideWorkflowApproval>[2]>,
) {
  if (!input.runId || !input.owner || !input.target || !input.claim || !Number.isSafeInteger(input.now) || input.now < 0) {
    throw new Error('Invalid research workflow input');
  }
  const graph = [
    { id: 'research', needs: [] }, { id: 'draft', needs: ['research'], retries: 1 },
    { id: 'approval', needs: ['draft'] }, { id: 'publish', needs: ['approval'] },
  ];
  let runs = initialRuns(graph);
  const start = (step: string) => { runs = markStarted(graph, runs, step, input.now); return runs[step].attempts; };
  const finish = (step: string, attempt: number, ok: boolean) => {
    runs = onFinished(graph, runs, step, ok ? 'succeeded' : 'failed',
      { nowMs: input.now, backoffMs: () => 0, expectedAttempt: attempt }).runs;
  };
  const research = start('research');
  const [finding] = reviewResearchEvidence([{ id: input.claim, maxAge: 30 }], input.evidence, input.now);
  finish('research', research, finding.status === 'supported');
  if (finding.status !== 'supported') return { state: 'needs_research', finding: finding.status, runs };
  let draftAttempt = start('draft');
  if (input.transientFailure) {
    finish('draft', draftAttempt, false);
    draftAttempt = start('draft');
  }
  const body = await draft(finding.sources);
  finish('draft', draftAttempt, true);
  const encoded = new TextEncoder().encode(JSON.stringify([input.runId, input.owner, input.target, input.claim, finding.sources, body]));
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoded))]
    .map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const approval = start('approval');
  const decision = decideWorkflowApproval({ requester: input.owner, digest, deadline: input.deadline, required: { reviewer: 1 } },
    input.approvers, await receiveVotes(digest), input.now);
  if (decision.state === 'waiting') return { state: 'waiting_approval', draftAttempts: draftAttempt, sources: finding.sources };
  finish('approval', approval, decision.state === 'approved');
  if (decision.state !== 'approved') return { state: decision.state, runs };
  finish('publish', start('publish'), true);
  return { state: runStatus(graph, runs), draftAttempts: draftAttempt, plan: { target: input.target, body, sources: finding.sources } };
}
