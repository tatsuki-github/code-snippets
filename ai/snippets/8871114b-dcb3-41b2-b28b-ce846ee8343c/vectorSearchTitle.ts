/**
 * ベクトル検索 API 2.1 の vectorSearchResults.title 用。
 * 単一ページ「foo 1ページ」と範囲「foo 1–3ページ」（en dash U+2013 または ASCII hyphen）に対応。
 */

export const VECTOR_SEARCH_PAGE_TITLE_SUFFIX = /\s+(?:\d+|\d+[–-]\d+)ページ$/;

const VECTOR_SEARCH_PAGE_TITLE_CAPTURE = /^(.+?)\s+(?:\d+|\d+[–-]\d+)ページ$/;

export function stripVectorSearchPageSuffix(title: string): string {
  return title.replace(VECTOR_SEARCH_PAGE_TITLE_SUFFIX, '');
}

/** タイトルから「ファイル名」部分のみ返す。マッチしなければ null */
export function parseBaseNameFromVectorSearchTitle(title: string | undefined | null): string | null {
  if (!title) return null;
  const m = title.match(VECTOR_SEARCH_PAGE_TITLE_CAPTURE);
  return m ? m[1] : null;
}

const VECTOR_SEARCH_PAGE_NUMBERS_CAPTURE = /\s+(\d+)(?:[–-](\d+))?ページ\s*$/;

/** タイトル末尾のページ表記から読み込むページ番号列を返す。無効・未マッチ時は [] */
export function parsePageNumbersFromVectorSearchTitle(title: string | undefined | null): number[] {
  if (!title) return [];
  const m = title.match(VECTOR_SEARCH_PAGE_NUMBERS_CAPTURE);
  if (!m) return [];
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : start;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
    return [];
  }
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);
  return pages;
}
