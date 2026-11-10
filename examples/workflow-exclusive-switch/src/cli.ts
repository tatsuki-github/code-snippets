import { readFile } from 'node:fs/promises';
import { chooseWorkflowBranch } from './lib/workflowExclusiveSwitch';

export function run(s: { data: unknown; cases: Parameters<typeof chooseWorkflowBranch>[1] }) {
  return chooseWorkflowBranch(s.data, s.cases, 'review');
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
