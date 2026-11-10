import { readFile } from 'node:fs/promises';
import { verifyRagEvidenceSpans } from './lib/ragEvidenceSpans';

export function run(s: { sources: Parameters<typeof verifyRagEvidenceSpans>[0]; cites: Parameters<typeof verifyRagEvidenceSpans>[1] }) {
  return verifyRagEvidenceSpans(s.sources, s.cites);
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
