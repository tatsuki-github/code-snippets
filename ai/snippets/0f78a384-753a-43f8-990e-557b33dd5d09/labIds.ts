/**
 * 検査室・実験室の ID: マイクロプレートのウェル位置（A1〜H12 / 96 穴、A1〜P24 / 384 穴）と、検体 ID の検査桁（Luhn mod 36）。
 * 手入力・バーコードの読み取りミス（1 文字の誤り、隣り合う文字の入れ替え）を、登録前に見つける。
 */
export type PlateFormat = 96 | 384;
const DIMS: Record<PlateFormat, { rows: number; cols: number }> = { 96: { rows: 8, cols: 12 }, 384: { rows: 16, cols: 24 } };
export type Well = { row: number; col: number; label: string };

/** "A1" "a01" "Ａ１"（全角）を解釈する。範囲外・形式違いは null。label は A01 の形に正規化する。 */
export function parseWell(input: string, plate: PlateFormat = 96): Well | null {
  const m = /^([A-Za-z])\s*0*(\d{1,2})$/.exec(input.normalize('NFKC').trim());
  if (!m) return null;
  const row = m[1]!.toUpperCase().charCodeAt(0) - 65, col = Number(m[2]);
  const d = DIMS[plate];
  if (row < 0 || row >= d.rows || col < 1 || col > d.cols) return null;
  return { row, col, label: `${String.fromCharCode(65 + row)}${String(col).padStart(2, '0')}` };
}
/** 通し番号（0 始まり）からウェル位置。order='column' は A1,B1,…,H1,A2…（装置の既定が多い）、'row' は A1,A2,…,A12,B1…。 */
export function wellAt(index: number, plate: PlateFormat = 96, order: 'row' | 'column' = 'column'): Well {
  const d = DIMS[plate];
  if (!Number.isInteger(index) || index < 0 || index >= d.rows * d.cols) throw new RangeError('index out of range');
  const row = order === 'column' ? index % d.rows : Math.floor(index / d.cols), col = (order === 'column' ? Math.floor(index / d.rows) : index % d.cols) + 1;
  return { row, col, label: `${String.fromCharCode(65 + row)}${String(col).padStart(2, '0')}` };
}
export const wellIndex = (w: Well, plate: PlateFormat = 96, order: 'row' | 'column' = 'column') => (order === 'column' ? (w.col - 1) * DIMS[plate].rows + w.row : w.row * DIMS[plate].cols + (w.col - 1));
export const plateCapacity = (plate: PlateFormat) => DIMS[plate].rows * DIMS[plate].cols;

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const N = ALPHABET.length; // 36
const valueOf = (ch: string) => ALPHABET.indexOf(ch);
/** Luhn mod N の検査文字を求める（0-9A-Z の文字列に対して）。 */
export function checkChar(base: string): string {
  let factor = 2, sum = 0;
  for (let i = base.length - 1; i >= 0; i--) {
    const v = valueOf(base[i]!);
    if (v < 0) throw new RangeError(`invalid character: ${base[i]}`);
    const add = factor * v;
    sum += Math.floor(add / N) + (add % N);
    factor = factor === 2 ? 1 : 2;
  }
  return ALPHABET[(N - (sum % N)) % N]!;
}
export const withCheckChar = (base: string) => base + checkChar(base);
/** 検査文字が正しいか。小文字・前後の空白・ハイフンは無視する。 */
export function hasValidCheckChar(code: string): boolean {
  const c = code.normalize('NFKC').trim().toUpperCase().replace(/-/g, '');
  return c.length >= 2 && [...c].every((ch) => valueOf(ch) >= 0) && checkChar(c.slice(0, -1)) === c.slice(-1);
}
/** 検体 ID: S + 8 桁の連番 + 検査文字（例: S00000123X）。seq は 1〜99,999,999。 */
export function sampleId(seq: number): string {
  if (!Number.isInteger(seq) || seq < 1 || seq > 99_999_999) throw new RangeError('seq out of range');
  return withCheckChar(`S${String(seq).padStart(8, '0')}`);
}
/** 検体 ID の検証と正規化（大文字化・ハイフン除去）。不正なら null。 */
export function parseSampleId(input: string): { id: string; seq: number } | null {
  const c = input.normalize('NFKC').trim().toUpperCase().replace(/-/g, '');
  return /^S\d{8}[0-9A-Z]$/.test(c) && hasValidCheckChar(c) ? { id: c, seq: Number(c.slice(1, 9)) } : null;
}
