import { readFile } from 'node:fs/promises';
import { batchAiDocumentPages } from './lib/docAiPageBatches';

export function run(s: { pages: Parameters<typeof batchAiDocumentPages>[0]; budget: Parameters<typeof batchAiDocumentPages>[1] }) {
  return batchAiDocumentPages(s.pages, s.budget);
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
