import { readFile } from 'node:fs/promises';
import { coverXyzTiles } from './lib/xyzTileCover';

export function run(s: { bbox: Parameters<typeof coverXyzTiles>[0]; zoom: number; limit?: number }) {
  return coverXyzTiles(s.bbox, s.zoom, s.limit);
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
