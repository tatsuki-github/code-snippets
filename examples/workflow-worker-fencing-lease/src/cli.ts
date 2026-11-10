import { readFile } from 'node:fs/promises';
import { claimWorkflowLease, requireCurrentWorkflowLease, type WorkflowLease } from './lib/workflowWorkerLease';

export function run(s: { prior: WorkflowLease; claim: Parameters<typeof claimWorkflowLease>[1]; finishAs: string; finishFence: number }) {
  const result = claimWorkflowLease(s.prior, s.claim);
  requireCurrentWorkflowLease(result.lease, s.finishAs, s.finishFence, s.claim.now);
  return result;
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
