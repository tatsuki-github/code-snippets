import { readFile } from 'node:fs/promises';
import { planHlsLiveResume } from './lib/hlsLiveWindow';

export function run(s: { playlist: string; checkpoint: number }) {
  return planHlsLiveResume(s.playlist, 'https://broadcast.example/live/list.m3u8', s.checkpoint);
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
