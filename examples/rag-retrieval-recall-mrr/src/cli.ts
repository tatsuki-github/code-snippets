import { readFile } from 'node:fs/promises';
import { measureRagRetrieval } from './lib/ragRetrievalMetrics';

export function run(s: { cases: Parameters<typeof measureRagRetrieval>[0]; k: number }) {
  return measureRagRetrieval(s.cases, s.k);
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
