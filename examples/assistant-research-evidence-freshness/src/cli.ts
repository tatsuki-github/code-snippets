import { readFile } from 'node:fs/promises';
import { reviewResearchEvidence } from './lib/assistantResearchEvidence';

export function run(s: { claims: Parameters<typeof reviewResearchEvidence>[0]; evidence: Parameters<typeof reviewResearchEvidence>[1]; asOf: number }) {
  return reviewResearchEvidence(s.claims, s.evidence, s.asOf);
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
