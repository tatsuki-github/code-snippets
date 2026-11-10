import { readFile } from 'node:fs/promises';
import { comparePromptRevisions } from './lib/promptPairedRegression';

export function run(s: { old: Parameters<typeof comparePromptRevisions>[0]; next: Parameters<typeof comparePromptRevisions>[1]; critical: string[] }) {
  return comparePromptRevisions(s.old, s.next, new Set(s.critical));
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
