import { readFile } from 'node:fs/promises';
import { decideGrokToolBatch } from './lib/grokHookToolBatchPolicy';

export function run(s: { frame: Parameters<typeof decideGrokToolBatch>[0]; rules: Parameters<typeof decideGrokToolBatch>[1] }) {
  return decideGrokToolBatch(s.frame, s.rules);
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
