export type HtmlPdfPageSize = 'a3' | 'a4' | 'a5' | 'letter' | 'legal';

export type HtmlPdfRenderOptions = {
  pageSize: HtmlPdfPageSize;
  pageBreaks: boolean;
};

export const DEFAULT_HTML_PDF_RENDER_OPTIONS: HtmlPdfRenderOptions = {
  pageSize: 'a4',
  pageBreaks: false,
};

const PAGE_SIZE_MM: Record<HtmlPdfPageSize, { widthMm: number; heightMm: number }> = {
  a3: { widthMm: 297, heightMm: 420 },
  a4: { widthMm: 210, heightMm: 297 },
  a5: { widthMm: 148, heightMm: 210 },
  letter: { widthMm: 216, heightMm: 279 },
  legal: { widthMm: 216, heightMm: 356 },
};

const PUPPETEER_FORMAT: Record<HtmlPdfPageSize, 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal'> = {
  a3: 'A3',
  a4: 'A4',
  a5: 'A5',
  letter: 'Letter',
  legal: 'Legal',
};

const VALID_PAGE_SIZES = new Set<string>(Object.keys(PAGE_SIZE_MM));

export function isHtmlPdfPageSize(value: unknown): value is HtmlPdfPageSize {
  return typeof value === 'string' && VALID_PAGE_SIZES.has(value);
}

export function pageWidthMmForSize(pageSize: HtmlPdfPageSize): number {
  return PAGE_SIZE_MM[pageSize].widthMm;
}

export function pageHeightMmForSize(pageSize: HtmlPdfPageSize): number {
  return PAGE_SIZE_MM[pageSize].heightMm;
}

export function puppeteerFormatForSize(
  pageSize: HtmlPdfPageSize,
): 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' {
  return PUPPETEER_FORMAT[pageSize];
}

/**
 * Parse optional render options from POST body.
 * Returns null when invalid values are explicitly provided.
 */
export function parseHtmlPdfRenderOptions(body: unknown): HtmlPdfRenderOptions | null {
  if (!body || typeof body !== 'object') {
    return { ...DEFAULT_HTML_PDF_RENDER_OPTIONS };
  }

  const record = body as Record<string, unknown>;
  let pageSize = DEFAULT_HTML_PDF_RENDER_OPTIONS.pageSize;
  if (record.pageSize !== undefined) {
    if (!isHtmlPdfPageSize(record.pageSize)) {
      return null;
    }
    pageSize = record.pageSize;
  }

  let pageBreaks = DEFAULT_HTML_PDF_RENDER_OPTIONS.pageBreaks;
  if (record.pageBreaks !== undefined) {
    if (typeof record.pageBreaks !== 'boolean') {
      return null;
    }
    pageBreaks = record.pageBreaks;
  }

  return { pageSize, pageBreaks };
}
