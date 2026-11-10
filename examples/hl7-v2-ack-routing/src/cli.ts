import { readFile } from 'node:fs/promises';
import { buildHl7OriginalAck } from './lib/hl7v2OriginalAck';

export function run(s: { message: string; ack: Parameters<typeof buildHl7OriginalAck>[1] }) {
  return { ack: buildHl7OriginalAck(s.message, s.ack) };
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
