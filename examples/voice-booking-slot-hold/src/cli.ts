import { readFile } from 'node:fs/promises';
import { planVoiceBookingHold } from './lib/voiceBookingHold';

export function run(s: { rows: Parameters<typeof planVoiceBookingHold>[0]; request: Parameters<typeof planVoiceBookingHold>[1]; now: number }) {
  return planVoiceBookingHold(s.rows, s.request, s.now);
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
