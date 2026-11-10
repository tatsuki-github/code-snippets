import { readFile } from 'node:fs/promises';
import { dropFrameIndex } from './lib/smpteDropframe';

export function run(s: { nominal: 30 | 60; labels: string[] }) {
  return s.labels.map((label) => dropFrameIndex(label, s.nominal));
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
