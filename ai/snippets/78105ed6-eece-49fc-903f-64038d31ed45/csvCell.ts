// Excel / Google スプレッドシートで数式として解釈される先頭文字（CSV インジェクション対策の対象）
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * CSV の 1 セルを二重引用符で囲む。
 * - 内部の `"` は `""` にエスケープ
 * - 文字列が数式の先頭文字で始まる場合は `'` を前置して数式として実行されないようにする
 *   （数値型の負数などはそのまま）
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const safe = typeof value === 'string' && FORMULA_START.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** 互換用の別名 */
export const wrapInvoiceCsvValue = escapeCsvCell;
