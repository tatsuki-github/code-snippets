/** 法人番号・適格請求書発行事業者の登録番号（T + 13桁）の形式検証。法人はチェックデジットまで検証する。 */
const toAscii = (s: string) => s.normalize('NFKC').replace(/[‐‑‒–—―ー－\-\s]/g, '');

/** 法人番号（13桁）のチェックデジットを検証する。先頭 1 桁がチェックデジット。 */
export function isValidCorporateNumber(input: string): boolean {
  const n = toAscii(input);
  if (!/^\d{13}$/.test(n)) return false;
  const digits = n.slice(1).split('').reverse().map(Number); // 右から 1..12 桁目
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 2), 0);
  return 9 - (sum % 9) === Number(n[0]);
}

export type InvoiceNumberResult =
  | { valid: false; reason: 'format' }
  | { valid: true; normalized: string; digits: string; kind: 'corporation' | 'other' };

/**
 * "T1234567890123" 形式を検証して正規化する（全角・ハイフン・空白を許容）。
 * 13桁が法人番号の場合のみチェックデジットを検証する。個人事業主の番号は法人番号ではないため形式のみ確認する。
 * 実在確認（登録されているか）は国税庁の公表サイト／Web-API で行うこと。
 */
export function parseInvoiceNumber(input: string): InvoiceNumberResult {
  const s = toAscii(input).toUpperCase();
  const m = /^T(\d{13})$/.exec(s);
  if (!m) return { valid: false, reason: 'format' };
  const digits = m[1]!;
  // チェックデジットが合えば法人番号として扱う。不一致でも個人事業主の番号の可能性があるため無効にはせず kind を 'other' にする。
  if (isValidCorporateNumber(digits)) return { valid: true, normalized: `T${digits}`, digits, kind: 'corporation' };
  return { valid: true, normalized: `T${digits}`, digits, kind: 'other' };
}

/** 入力欄の正規化: 全角・ハイフン・空白を除いて法人番号 13 桁を返す。検査用数字が合わなければ null。 */
export function parseCorporateNumber(input: string): string | null {
  const n = toAscii(input);
  return isValidCorporateNumber(n) ? n : null;
}
/** 表示用に 4-4-5 桁で区切る（例: 7000-0120-50002）。13 桁でなければそのまま返す。 */
export const formatCorporateNumber = (n: string) => (/^\d{13}$/.test(n) ? `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}` : n);
