import { readFile } from 'node:fs/promises';
import { fingerprintAgentDraft, planApprovedDraft } from './lib/agentDraftApprovalBinding';

export async function run(s: { draft: Parameters<typeof fingerprintAgentDraft>[0]; recipient?: string }) {
  const fingerprint = await fingerprintAgentDraft(s.draft);
  const finalDraft = s.recipient ? { ...s.draft, to: [s.recipient] } : s.draft;
  const plan = await planApprovedDraft(finalDraft, { owner: s.draft.owner, fingerprint, expiresAt: 100 }, 10);
  return { draftId: plan.draftId, recipients: plan.recipients, bound: plan.deliveryId === fingerprint };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
