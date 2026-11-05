import { parsePageNumbersFromVectorSearchTitle } from './vectorSearchTitle';

export const MAX_PDF_PAGES_TO_LOAD = 30;

function capPdfPageList(pages: number[]): number[] {
  if (pages.length <= MAX_PDF_PAGES_TO_LOAD) return pages;
  return pages.slice(0, MAX_PDF_PAGES_TO_LOAD);
}

function normalizePdfPageList(pages: number[]): number[] {
  const unique = [...new Set(pages.filter((p) => Number.isFinite(p) && p >= 1))].sort(
    (a, b) => a - b,
  );
  return capPdfPageList(unique);
}

export function resolvePdfPagesForModal(params: {
  pages?: number[];
  title: string;
  fallbackPage: number;
}): number[] {
  if (params.pages && params.pages.length > 0) {
    return normalizePdfPageList(params.pages);
  }
  const fromTitle = parsePageNumbersFromVectorSearchTitle(params.title);
  if (fromTitle.length > 0) {
    return capPdfPageList(fromTitle);
  }
  return [params.fallbackPage];
}

export function mergePdfPageTexts(texts: string[]): string {
  return texts.filter((t) => t.trim().length > 0).join('\n\n');
}

export type PageHighlightSpan = {
  page: number;
  start: number;
  end: number;
};

/** 複数ページ結合テキスト上で highlightSpans のオフセットを調整する */
export function adjustHighlightSpansForMergedPages(
  spans: PageHighlightSpan[],
  pagesToLoad: number[],
  pageTexts: string[],
): Array<{ start: number; end: number }> {
  const pageOffsets = new Map<number, number>();
  let offset = 0;
  for (let i = 0; i < pagesToLoad.length; i += 1) {
    pageOffsets.set(pagesToLoad[i]!, offset);
    const pageText = pageTexts[i] ?? '';
    if (i < pagesToLoad.length - 1) {
      offset += pageText.length + 2;
    }
  }

  return spans
    .filter((span) => pageOffsets.has(span.page))
    .map((span) => {
      const pageOffset = pageOffsets.get(span.page) ?? 0;
      return {
        start: span.start + pageOffset,
        end: span.end + pageOffset,
      };
    });
}
