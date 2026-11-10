import { readFile } from 'node:fs/promises';
import { evaluateWorkflowRecordChange } from './lib/workflowRecordTrigger';

export function run(s: { old: Parameters<typeof evaluateWorkflowRecordChange>[0]; next: Parameters<typeof evaluateWorkflowRecordChange>[1]; fields: string[] }) {
  return evaluateWorkflowRecordChange(s.old, s.next, s.fields);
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
