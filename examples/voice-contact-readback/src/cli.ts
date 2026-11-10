import { readFile } from 'node:fs/promises';
import { confirmVoiceContact } from './lib/voiceContactReadback';

export function run(s: { candidate: Parameters<typeof confirmVoiceContact>[0]; reply: Parameters<typeof confirmVoiceContact>[1] }) {
  return confirmVoiceContact(s.candidate, s.reply);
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
