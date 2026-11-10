import { readFile } from 'node:fs/promises';
import { planWorkflowRedrive } from './lib/workflowDeadLetterRedrive';

export function run(s: { entry: Parameters<typeof planWorkflowRedrive>[0]; operator: Parameters<typeof planWorkflowRedrive>[1] }) {
  return planWorkflowRedrive(s.entry, s.operator);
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
