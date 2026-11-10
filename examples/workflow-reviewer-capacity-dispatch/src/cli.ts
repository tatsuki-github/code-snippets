import { readFile } from 'node:fs/promises';
import { dispatchWorkflowReviews } from './lib/workflowReviewerCapacity';

export function run(s: { reviews: Parameters<typeof dispatchWorkflowReviews>[0]; reviewers: Parameters<typeof dispatchWorkflowReviews>[1] }) {
  return dispatchWorkflowReviews(s.reviews, s.reviewers);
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
