export type SearchAnalyticsRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

export async function collectSearchAnalytics(
  getPage: (request: { startRow: number; rowLimit: number }) => Promise<{ rows?: SearchAnalyticsRow[] }>,
  { rowLimit = 25_000, maxPages = 10 }: { rowLimit?: number; maxPages?: number } = {},
) {
  if (!Number.isSafeInteger(rowLimit) || rowLimit < 1 || rowLimit > 25_000 ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 || !Number.isSafeInteger(maxPages * rowLimit)) {
    throw new RangeError('Invalid Search Console pagination limits');
  }
  const result: SearchAnalyticsRow[] = [];
  for (let page = 0; page < maxPages; page++) {
    const response = await getPage({ startRow: page * rowLimit, rowLimit });
    const rows = response.rows === undefined ? [] : response.rows;
    if (!Array.isArray(rows) || rows.length > rowLimit) throw new TypeError('Invalid Search Console rows');
    for (const row of rows) {
      if (!row || ![row.clicks, row.impressions, row.ctr, row.position].every(Number.isFinite)) {
        throw new TypeError('Invalid Search Console row');
      }
      result.push(row);
    }
    if (rows.length < rowLimit) return result;
  }
  throw new RangeError('Search Console pagination limit reached before a final page');
}
