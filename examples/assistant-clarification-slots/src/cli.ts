import { readFile } from 'node:fs/promises';
import { clarifyAssistantTask } from './lib/assistantClarificationSlots';

export function run(s: { fields: Parameters<typeof clarifyAssistantTask>[0]; candidates: Parameters<typeof clarifyAssistantTask>[1] }) {
  return clarifyAssistantTask(s.fields, s.candidates);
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
