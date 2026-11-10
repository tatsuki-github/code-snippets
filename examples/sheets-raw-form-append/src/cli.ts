import { readFile } from 'node:fs/promises';
import { buildSheetsRawAppend } from './lib/sheetsRawAppend';

export function run(s: { sheet: string; rows: (string | number | boolean)[][] }) {
  return buildSheetsRawAppend('fixture-sheet', s.sheet, s.rows);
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
