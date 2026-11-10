import { readFile } from 'node:fs/promises';
import { collectSearchAnalytics, type SearchAnalyticsRow } from './lib/searchConsoleRows';

export async function run(s: { pages: SearchAnalyticsRow[][]; rowLimit: number }) {
  const offsets: number[] = [];
  const rows = await collectSearchAnalytics(async ({ startRow, rowLimit }) => {
    offsets.push(startRow);
    return { rows: s.pages[startRow / rowLimit] };
  }, { rowLimit: s.rowLimit });
  return { offsets, rows };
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
