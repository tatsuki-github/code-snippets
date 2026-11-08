/** 法人番号（13 桁・検査用数字）と適格請求書発行事業者の登録番号（T + 13 桁）の形式検証・正規化・表示整形。通信は行わない（実在確認は国税庁の公表サイト／Web-API で行う）。 */
const toHalf = (s: string) => s.normalize('NFKC');

/** 法人番号の検査用数字（先頭 1 桁）が正しいか。13 桁の半角数字のみ。 */
export function isValidCorporateNumber(num: string): boolean {
  if (!/^\d{13}$/.test(num)) return false;
  let sum = 0;
  for (let n = 1; n <= 12; n++) sum += Number(num[13 - n]) * (n % 2 === 1 ? 1 : 2); // 右から n 桁目（検査用数字を除く）
  return Number(num[0]) === 9 - (sum % 9);
}

export type InvoiceNumber = {
  /** 'T' + 13 桁（正規化後）。 */
  value: string;
  digits: string;
  /** 法人（法人番号と同じ 13 桁）として検査用数字が正しいか。個人事業者の番号は検査用数字の規則が無いため false になりうる。 */
  corporateCheckOk: boolean;
};
/** 登録番号を正規化する。全角・ハイフン・空白・小文字 t を許容（「Ｔ１２３４－５６７８…」→「T1234…」）。形式が不正なら null。 */
export function parseInvoiceNumber(input: string): InvoiceNumber | null {
  const s = toHalf(input).replace(/[\s\-ー‐‑–—−]/g, '').toUpperCase();
  const m = /^T(\d{13})$/.exec(s);
  if (!m) return null;
  return { value: s, digits: m[1]!, corporateCheckOk: isValidCorporateNumber(m[1]!) };
}

/** 表示用: T1234567890123 → "T1234567890123"（登録番号は区切らないのが一般的）。法人番号は 4-4-5 桁で区切る例: 7000-0120-50002。 */
export const formatCorporateNumber = (num: string) => (/^\d{13}$/.test(num) ? `${num.slice(0, 4)}-${num.slice(4, 8)}-${num.slice(8)}` : num);

/** 法人番号入力の正規化（全角・ハイフン・空白を除去して検査用数字を検証）。不正なら null。 */
export function parseCorporateNumber(input: string): string | null {
  const s = toHalf(input).replace(/[\s\-ー‐‑–—−]/g, '');
  return isValidCorporateNumber(s) ? s : null;
}
