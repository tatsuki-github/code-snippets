import { readFile } from 'node:fs/promises';
import { planWorkflowHttpRetry } from './lib/workflowDeadlineRetry';

export function run(s: { header: string; attempt: number }) {
  return planWorkflowHttpRetry(429, s.header, s.attempt, 1000, { maxAttempts: 3, baseMs: 300, maxDelayMs: 500, deadline: 10_000 });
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
