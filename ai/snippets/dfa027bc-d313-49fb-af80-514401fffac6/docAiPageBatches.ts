type Page = { page: number; tokens: number; bytes: number };
type Budget = { pages: number; tokens: number; bytes: number };

export function batchAiDocumentPages(pages: readonly Page[], budget: Budget) {
  const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
  if (![budget.pages, budget.tokens, budget.bytes].every(positive)) throw new RangeError('Invalid document batch budget');
  const output: { pages: number[]; tokens: number; bytes: number }[] = [];
  let batch = { pages: [] as number[], tokens: 0, bytes: 0 };
  let previous = 0;
  for (const page of pages) {
    if (![page.page, page.tokens, page.bytes].every(positive) || page.page <= previous) throw new TypeError('Invalid document page order or size');
    if (page.tokens > budget.tokens || page.bytes > budget.bytes) throw new RangeError('Single page exceeds document budget');
    if (batch.pages.length === budget.pages || page.tokens > budget.tokens - batch.tokens || page.bytes > budget.bytes - batch.bytes) {
      output.push(batch);
      batch = { pages: [], tokens: 0, bytes: 0 };
    }
    batch.pages.push(page.page);
    batch.tokens += page.tokens;
    batch.bytes += page.bytes;
    previous = page.page;
  }
  if (batch.pages.length) output.push(batch);
  return output;
}
