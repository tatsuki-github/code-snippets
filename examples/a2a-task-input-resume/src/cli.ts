import { readFile } from 'node:fs/promises';
import { authorizeA2ATaskInput } from './lib/a2aTaskInputResume';

export function run(s: { waiting: Parameters<typeof authorizeA2ATaskInput>[0]; reply: Parameters<typeof authorizeA2ATaskInput>[1] }) {
  return authorizeA2ATaskInput(s.waiting, s.reply);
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
