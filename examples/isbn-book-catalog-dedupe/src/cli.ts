import { readFile } from 'node:fs/promises';
import { normalizeIsbn13 } from './lib/isbnCatalogKey';

export function run(s: { ids: string[] }) {
  return [...new Set(s.ids.map(normalizeIsbn13))];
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
