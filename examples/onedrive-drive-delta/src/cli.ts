import { readFile } from 'node:fs/promises';
import { collectGraphDriveDelta, type DriveDeltaPage } from './lib/graphDriveDelta';

export function run(s: { initial: string; pages: Record<string, DriveDeltaPage> }) {
  return collectGraphDriveDelta(s.initial, async (url) => {
    const page = s.pages[url];
    if (!page) throw new Error('Unexpected fixture request');
    return page;
  });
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
