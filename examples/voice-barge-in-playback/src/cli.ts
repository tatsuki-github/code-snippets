import { readFile } from 'node:fs/promises';
import { planVoiceBargeIn } from './lib/voiceBargeIn';

export function run(s: { playback: Parameters<typeof planVoiceBargeIn>[0]; interrupted: string }) {
  return { current: planVoiceBargeIn(s.playback, s.interrupted), stale: planVoiceBargeIn(s.playback, 'old') };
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
