/** 金額を「最小通貨単位の整数」で扱う（浮動小数点誤差を避ける）。JPY は 0 桁、USD/EUR は 2 桁。 */
export type Money = { readonly amount: number; readonly currency: string };
const EXPONENT: Record<string, number> = { JPY: 0, KRW: 0, VND: 0, USD: 2, EUR: 2, GBP: 2, AUD: 2, CAD: 2, CNY: 2, SGD: 2, BHD: 3, KWD: 3 };
export const exponentOf = (currency: string): number => {
  const e = EXPONENT[currency.toUpperCase()];
  if (e === undefined) throw new RangeError(`unsupported currency: ${currency} (add it to EXPONENT)`);
  return e;
};

export function money(amount: number, currency: string): Money {
  if (!Number.isSafeInteger(amount)) throw new RangeError('amount must be a safe integer in minor units');
  exponentOf(currency);
  return { amount, currency: currency.toUpperCase() };
}
const same = (a: Money, b: Money) => {
  if (a.currency !== b.currency) throw new TypeError(`currency mismatch: ${a.currency} vs ${b.currency}`);
};
export const add = (a: Money, b: Money): Money => (same(a, b), money(a.amount + b.amount, a.currency));
export const subtract = (a: Money, b: Money): Money => (same(a, b), money(a.amount - b.amount, a.currency));

export type Rounding = 'round' | 'floor' | 'ceil' | 'trunc' | 'halfDown' | 'halfEven';
/** 分数 num/den を整数に丸める（浮動小数を使わず剰余で判定）。'round' は絶対値で四捨五入（0.5 は遠い側）、'halfDown' はちょうど 0.5 のときだけ 0 に近い側（社会保険料の「50 銭以下切り捨て・50 銭超切り上げ」）、'halfEven' はちょうど 0.5 のときだけ偶数側（銀行丸め）。 */
export function divideRound(num: number, den: number, mode: Rounding = 'round'): number {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den === 0) throw new RangeError('num/den must be safe integers, den != 0');
  if (den < 0) (num = -num), (den = -den);
  const rem = num % den;
  const q = (num - rem) / den; // 0 方向への商
  if (rem === 0) return q;
  const neg = num < 0;
  if (mode === 'trunc') return q;
  if (mode === 'floor') return neg ? q - 1 : q;
  if (mode === 'ceil') return neg ? q : q + 1;
  const twice = Math.abs(rem) * 2;
  if (mode === 'halfDown') return twice > den ? (neg ? q - 1 : q + 1) : q;
  if (mode === 'halfEven') return twice > den || (twice === den && q % 2 !== 0) ? (neg ? q - 1 : q + 1) : q;
  return twice >= den ? (neg ? q - 1 : q + 1) : q;
}
export const multiply = (m: Money, num: number, den = 1, mode: Rounding = 'round'): Money => money(divideRound(m.amount * num, den, mode), m.currency);

/** 合計を比率で按分する（最大剰余法）。合計は必ず元の金額と一致する。例: 10000 円を 1:1:1 → 3334/3333/3333。 */
export function allocate(total: Money, ratios: readonly number[]): Money[] {
  if (ratios.length === 0 || ratios.some((r) => !Number.isSafeInteger(r) || r < 0)) throw new RangeError('ratios must be non-negative integers');
  const sum = ratios.reduce((a, b) => a + b, 0);
  if (sum === 0) throw new RangeError('sum of ratios must be positive');
  const sign = total.amount < 0 ? -1 : 1;
  const abs = Math.abs(total.amount);
  const base = ratios.map((r) => Math.floor((abs * r) / sum));
  const rems = ratios.map((r, i) => ({ i, rem: abs * r - base[i]! * sum }));
  let left = abs - base.reduce((a, b) => a + b, 0);
  for (const { i } of rems.sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left <= 0) break;
    base[i]! += 1;
    left--;
  }
  return base.map((v) => money(sign * v, total.currency));
}

/** "1,234.56" のような入力を小数誤差なしで最小単位に変換する。小数桁が通貨の桁数を超える場合は例外。 */
export function parseMoney(text: string, currency: string): Money {
  const exp = exponentOf(currency);
  const m = /^(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(text.trim().normalize('NFKC'));
  if (!m) throw new RangeError(`invalid amount: ${text}`);
  const frac = m[3] ?? '';
  if (frac.length > exp) throw new RangeError(`too many decimal places for ${currency}`);
  const minor = Number(m[2]!.replace(/,/g, '') + frac.padEnd(exp, '0'));
  return money(m[1] && minor !== 0 ? -minor : minor, currency);
}

/**
 * 帳票・Excel に書かれた円の金額を整数にする（円は小数なし）。
 * 対応: 「1,000円」「¥1,000」「￥１，０００」「△500」「▲500」「(500)」「-500」「全角」。マイナスの表記ゆれ（△▲）は会計資料で頻出。
 * 小数・単位つき（1億円・3万円）・桁区切りの誤り（12,34）・安全でない大きさは例外にする（黙って 0 や概算にしない）。
 */
export function parseJpAmount(text: string): number {
  let t = text.normalize('NFKC').replace(/\s/g, '').replace(/[¥￥円]/g, '');
  let neg = false;
  if (/^[△▲]/.test(t)) { neg = true; t = t.slice(1); }
  else if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  else if (t.startsWith('-')) { neg = true; t = t.slice(1); }
  if (!/^(\d{1,3}(,\d{3})+|\d+)$/.test(t)) throw new RangeError(`invalid amount: ${text}`);
  const n = Number(t.replace(/,/g, ''));
  if (!Number.isSafeInteger(n)) throw new RangeError(`amount is too large: ${text}`);
  return neg && n !== 0 ? -n : n;
}

export function formatMoney(m: Money, locale = 'ja-JP'): string {
  const exp = exponentOf(m.currency);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: m.currency, minimumFractionDigits: exp, maximumFractionDigits: exp }).format(m.amount / 10 ** exp);
}
