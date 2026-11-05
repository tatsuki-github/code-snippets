export type PdfPageSize = 'a3' | 'a4' | 'a5' | 'letter' | 'legal';

export type PdfExportOptions = {
  pageSize?: PdfPageSize;
  /** When true, use standard multi-page paper. When false, one page sized to content height. */
  pageBreaks?: boolean;
  /** @page margin in mm. Used for non-HTML kinds; HTML is printed without injected margins. */
  marginMm?: number;
};

export const DEFAULT_PDF_EXPORT_OPTIONS: Required<PdfExportOptions> = {
  pageSize: 'a4',
  pageBreaks: false,
  marginMm: 12,
};

/** Portrait width × height in mm. */
export const PDF_PAGE_SIZE_MM: Record<PdfPageSize, { widthMm: number; heightMm: number }> = {
  a3: { widthMm: 297, heightMm: 420 },
  a4: { widthMm: 210, heightMm: 297 },
  a5: { widthMm: 148, heightMm: 210 },
  letter: { widthMm: 216, heightMm: 279 },
  legal: { widthMm: 216, heightMm: 356 },
};

export const PDF_PAGE_SIZE_OPTIONS: ReadonlyArray<{ value: PdfPageSize; label: string }> = [
  { value: 'a3', label: 'A3' },
  { value: 'a4', label: 'A4' },
  { value: 'a5', label: 'A5' },
  { value: 'letter', label: 'Letter' },
  { value: 'legal', label: 'Legal' },
];

export const PDF_PAGE_SIZE_LABELS: Record<PdfPageSize, string> = {
  a3: 'A3',
  a4: 'A4',
  a5: 'A5',
  letter: 'Letter',
  legal: 'Legal',
};

export function isPdfPageSize(value: unknown): value is PdfPageSize {
  return (
    value === 'a3' ||
    value === 'a4' ||
    value === 'a5' ||
    value === 'letter' ||
    value === 'legal'
  );
}

export function resolvePdfExportOptions(
  options?: PdfExportOptions,
): Required<PdfExportOptions> {
  return {
    pageSize: options?.pageSize ?? DEFAULT_PDF_EXPORT_OPTIONS.pageSize,
    pageBreaks: options?.pageBreaks ?? DEFAULT_PDF_EXPORT_OPTIONS.pageBreaks,
    marginMm:
      options?.marginMm ?? DEFAULT_PDF_EXPORT_OPTIONS.marginMm,
  };
}

/**
 * Default PDF page options by download kind.
 * html → printed as-is (no injected @page/margins; dialog page options unused).
 * text/md/… → A4 with page breaks + 12mm margins.
 */
export function defaultPdfOptionsForKind(
  kind: 'html' | 'markdown' | 'text' | 'json' | 'csv' | 'snippet' | 'plain',
): Required<PdfExportOptions> {
  if (kind === 'html') {
    return { pageSize: 'a4', pageBreaks: true, marginMm: 0 };
  }
  return { pageSize: 'a4', pageBreaks: true, marginMm: 12 };
}
