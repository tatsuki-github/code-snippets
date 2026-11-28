/**
 * 日本語の数値表記。万・億・兆の区切り（1億2,345万6,789）、漢数字（百二十三）、大字（壱百弐拾参。契約書・領収書向け）、
 * そして「1.5万」「3億2千万」のような表記を数値へ戻す。約 9,007 兆（Number の安全な整数の上限）まで。整数のみ。外部ライブラリ不要。
 */
const MAX = Number.MAX_SAFE_INTEGER; // 約 9,007 兆（Number で正確に扱える整数の上限）
const check = (n: number) => {
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX) throw new RangeError('0 以上 9,007 兆（Number の安全な整数の上限）までの整数にしてください');
};
const BIG = ['', '万', '億', '兆'];

/** 123456789 → '1億2,345万6,789'（桁区切り付き）。comma:false で区切り無し。0 は '0' */
export function formatManOku(n: number, comma = true): string {
  check(n);
  if (n === 0) return '0';
  const parts: string[] = [];
  for (let i = 3; i >= 0; i--) {
    const g = Math.floor(n / 10 ** (4 * i)) % 10_000;
    if (g) parts.push(`${comma ? g.toLocaleString('en-US') : g}${BIG[i]}`);
  }
  return parts.join('');
}
/** 短い表記: 123456789 → '1.23億'（有効数字 digits 桁・既定 3）。万未満はそのまま */
export function shortJa(n: number, digits = 3): string {
  check(n);
  if (n < 10_000) return String(n);
  const i = Math.min(3, Math.floor((String(n).length - 1) / 4));
  const v = Number((n / 10 ** (4 * i)).toPrecision(digits));
  return `${v}${BIG[i]}`;
}

const KAN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DAIJI = ['零', '壱', '弐', '参', '四', '五', '六', '七', '八', '九'];
function group(g: number, digits: string[], units: string[], keepOne: boolean): string {
  let s = '';
  for (let p = 3; p >= 0; p--) {
    const d = Math.floor(g / 10 ** p) % 10;
    if (!d) continue;
    if (p === 0) s += digits[d]!;
    else s += (d === 1 && !keepOne ? '' : digits[d]!) + units[p]!;
  }
  return s;
}
function toJa(n: number, digits: string[], units: string[], keepOne: boolean): string {
  check(n);
  if (n === 0) return digits[0]!;
  let s = '';
  for (let i = 3; i >= 0; i--) {
    const g = Math.floor(n / 10 ** (4 * i)) % 10_000;
    if (!g) continue;
    // 万・億・兆の直前の「一」は省かない（一万・一億）
    s += (i > 0 && g === 1 ? digits[1]! : group(g, digits, units, keepOne)) + BIG[i];
  }
  return s;
}
/** 漢数字: 123 → '百二十三'、10000 → '一万'、1010 → '千十' */
export const toKanji = (n: number) => toJa(n, KAN, ['', '十', '百', '千'], false);
/** 大字（改ざん防止の旧字体）: 1234 → '壱千弐百参拾四'。「壱」は桁の前でも省かない */
export const toDaiji = (n: number) => toJa(n, DAIJI, ['', '拾', '百', '千'], true);

const KAN_VAL: Record<string, number> = { 〇: 0, 零: 0, 一: 1, 壱: 1, 二: 2, 弐: 2, 三: 3, 参: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const SMALL: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 千: 1000 };
const BIGV: Record<string, number> = { 万: 10_000, 億: 100_000_000, 兆: 1_000_000_000_000 };

/**
 * 日本語の数の表記を数値にする。'1億2,345万6,789'・'1.5万'・'3億2千万'・'百二十三'・'壱千弐百参拾四'・'１２，３４５'・'3,000円' に対応。
 * 解釈できなければ NaN（例外にせず、入力欄の検証に使えるように）。
 */
export function parseJaNumber(input: string): number {
  const s = input.normalize('NFKC').replace(/[,\s円¥￥]/g, '');
  if (!s) return NaN;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  let total = 0, section = 0, cur = '', digit: number | null = null, sawAny = false;
  const flushDigit = () => { if (cur) { digit = Number(cur); cur = ''; } };
  for (const ch of s) {
    if (/[0-9.]/.test(ch)) { cur += ch; sawAny = true; continue; }
    if (ch in KAN_VAL) { flushDigit(); digit = (digit === null ? 0 : digit * 10) + KAN_VAL[ch]!; sawAny = true; continue; }
    if (ch in SMALL) { flushDigit(); section += (digit ?? 1) * SMALL[ch]!; digit = null; sawAny = true; continue; }
    if (ch in BIGV) { flushDigit(); total += (section + (digit ?? 0) || 1) * BIGV[ch]!; section = 0; digit = null; sawAny = true; continue; }
    return NaN;
  }
  flushDigit();
  if (!sawAny) return NaN;
  const result = total + section + (digit ?? 0);
  if (!Number.isFinite(result)) return NaN;
  return Number.isInteger(result) ? result : Number(result.toFixed(6)); // 小数の誤差だけ丸める（大きな整数は触らない）
}
