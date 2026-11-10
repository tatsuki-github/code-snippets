import { readFile } from 'node:fs/promises';
import { gateLlmEvalSlices } from './lib/llmEvalSliceGate';

export function run(s: { rows: Parameters<typeof gateLlmEvalSlices>[0]; rules: Parameters<typeof gateLlmEvalSlices>[1] }) {
  return gateLlmEvalSlices(s.rows, s.rules);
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
