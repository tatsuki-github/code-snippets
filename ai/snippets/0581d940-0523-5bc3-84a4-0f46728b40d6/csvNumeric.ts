/**
 * 為替 CSV 等のセル文字列を数値に変換する（クォート除去・NaN は 0）。
 */
export function parseCsvNumericCell(raw: string): number {
  const v = String(raw ?? '')
    .trim()
    .replace(/^"|"$/g, '');
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : n;
}
