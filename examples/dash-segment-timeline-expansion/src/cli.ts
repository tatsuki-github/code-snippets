import { readFile } from 'node:fs/promises';
import { expandDashTimeline, type SegmentTime } from './lib/dashSegmentTimeline';

export function run(s: { entries: SegmentTime[]; end?: number }) {
  return expandDashTimeline(s.entries, s.end);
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
