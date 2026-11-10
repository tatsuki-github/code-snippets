import { readFile } from 'node:fs/promises';
import { prepareAssistantDigest } from './lib/assistantDigestCheckpoint';

export function run(s: { scope: string; after: number; through: number; entries: Parameters<typeof prepareAssistantDigest>[3] }) {
  return prepareAssistantDigest(s.scope, s.after, s.through, s.entries);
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
