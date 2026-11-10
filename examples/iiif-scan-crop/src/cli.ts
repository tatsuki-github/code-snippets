import { readFile } from 'node:fs/promises';
import { planIiifImageCrop } from './lib/iiifImageCrop';

export function run(s: { service: string; image: { width: number; height: number }; requested: Parameters<typeof planIiifImageCrop>[2]; maxWidth: number }) {
  return planIiifImageCrop(s.service, s.image, s.requested, s.maxWidth);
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
