type Proposal = { field: 'effective-date' | 'notice-days'; value: string; page: number; quote: string };

export function verifyDocumentFieldEvidence(pages: readonly { page: number; text: string }[], proposals: readonly Proposal[]) {
  const byPage = new Map(pages.map(({ page, text }) => [page, text]));
  if (byPage.size !== pages.length || proposals.length > 2) throw new TypeError('Invalid document extraction inventory');
  const seen = new Set<string>();
  return proposals.map(({ field, value, page, quote }) => {
    if (seen.has(field) || typeof value !== 'string' || !value || typeof quote !== 'string' ||
        !quote.trim() || quote.length > 120 || !byPage.get(page)?.includes(quote)) {
      throw new TypeError('Missing or conflicting document evidence');
    }
    seen.add(field);
    if (field === 'effective-date') {
      const day = /^開始日[：:]\s*(\d{4}-\d{2}-\d{2})$/.exec(quote)?.[1];
      const parsed = day ? new Date(day + 'T00:00:00Z') : new Date(NaN);
      if (day !== value || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
        throw new TypeError('Extracted date does not match evidence');
      }
    } else if (field !== 'notice-days' || /^通知期間[：:]\s*([1-9]\d{0,2})日$/.exec(quote)?.[1] !== value) {
      throw new TypeError('Extracted notice period does not match evidence');
    }
    return { field, value, page };
  });
}
