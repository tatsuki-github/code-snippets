import { readFile } from 'node:fs/promises';
import { buildHandoffEvidence } from './lib/handoffEvidencePacket';

export function run(s: { turns: Parameters<typeof buildHandoffEvidence>[0]; proposed: Parameters<typeof buildHandoffEvidence>[1] }) {
  return buildHandoffEvidence(s.turns, s.proposed);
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
