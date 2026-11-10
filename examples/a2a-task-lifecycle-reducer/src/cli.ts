import { readFile } from 'node:fs/promises';
import { applyA2ATaskUpdate, type TaskUpdate } from './lib/a2aTaskLifecycle';

export function run(s: { updates: TaskUpdate[] }) {
  return s.updates.reduce<TaskUpdate | null>(applyA2ATaskUpdate, null);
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
