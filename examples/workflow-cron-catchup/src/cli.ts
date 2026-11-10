import { readFile } from 'node:fs/promises';
import { planWorkflowCronCatchup } from './lib/workflowCronCatchup';

export function run(s: { cron: string; after: number; through: number; limit: number }) {
  return planWorkflowCronCatchup('daily-bot', s.cron, s.after, s.through, s.limit);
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
