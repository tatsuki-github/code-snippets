import { readFile } from 'node:fs/promises';
import { convertCocoBoxes } from './lib/cocoYoloBoxes';

export function run(s: { size: Parameters<typeof convertCocoBoxes>[0]; categories: number[]; boxes: Parameters<typeof convertCocoBoxes>[2] }) {
  return convertCocoBoxes(s.size, s.categories, s.boxes);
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
