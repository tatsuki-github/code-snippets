import { readFile } from 'node:fs/promises';
import { resolveJsonPointer } from './lib/jsonPointer';

export function run(s: { data: unknown; fields: Record<string, string> }) {
  return Object.fromEntries(Object.entries(s.fields).map(([name, pointer]) => [name, resolveJsonPointer(s.data, pointer)]));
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
