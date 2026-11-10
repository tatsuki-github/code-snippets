import { collectSearchAnalytics, type SearchAnalyticsRow } from './searchConsoleRows';

export async function run(s: { pages: SearchAnalyticsRow[][]; rowLimit: number }) {
  const offsets: number[] = [];
  const rows = await collectSearchAnalytics(async ({ startRow, rowLimit }) => {
    offsets.push(startRow);
    return { rows: s.pages[startRow / rowLimit] };
  }, { rowLimit: s.rowLimit });
  return { offsets, rows };
}
