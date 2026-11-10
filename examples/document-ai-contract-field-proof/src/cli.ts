import { readFile } from 'node:fs/promises';
import { verifyDocumentFieldEvidence } from './lib/docFieldEvidence';

export function run(s: { pages: Parameters<typeof verifyDocumentFieldEvidence>[0]; proposed: Parameters<typeof verifyDocumentFieldEvidence>[1] }) {
  return verifyDocumentFieldEvidence(s.pages, s.proposed);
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
