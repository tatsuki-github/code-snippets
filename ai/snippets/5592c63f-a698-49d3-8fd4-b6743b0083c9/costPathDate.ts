/**
 * Blob の cost/{yyyymm}/ 配下などで使う月キーを正規化する。
 * ハイフンを除去し、先頭から最大 6 桁を採用する。
 */
export function normalizeCostYYYYMM(input: string): string {
  return (input || '').replace(/-/g, '').slice(0, 6);
}
