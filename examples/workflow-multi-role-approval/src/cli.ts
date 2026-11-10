import { readFile } from 'node:fs/promises';
import { decideWorkflowApproval } from './lib/workflowApprovalQuorum';

export function run(s: { policy: Parameters<typeof decideWorkflowApproval>[0]; approvers: Parameters<typeof decideWorkflowApproval>[1]; votes: Parameters<typeof decideWorkflowApproval>[2]; now: number }) {
  return decideWorkflowApproval(s.policy, s.approvers, s.votes, s.now);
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
