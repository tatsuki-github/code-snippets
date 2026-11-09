/**
 * 割り勘（飲み会・飲食店の会計）。合計を人数で割る・重みをつけて割る・料理ごとに食べた人だけで割る。端数は最大剰余法で配り、合計が必ず一致する。
 * - splitEven / splitWeighted: 1 円単位の負担額（合計 = total）。端数の 1 円ずつは先頭（既定）か末尾の人から
 * - collect: 集金額にする。unit 円単位（100 円など）に切り上げ、余りは surplus（幹事の預かり）。payer を指定すると、その人が差額を持って合計がちょうど一致する
 * - splitByItems: 品目ごとに食べた人（eaters。省略は全員）で割り、人ごとの合計を返す。品目の端数の 1 円は品目ごとに配り先をずらして偏らせない
 * 金額は円の整数。人数は 1〜1000、重みは正の有限数。
 */
const MAX_PEOPLE = 1000;
const int = (n: number, what: string, min = 0) => { if (!Number.isSafeInteger(n) || n < min) throw new RangeError(`${what} must be an integer >= ${min}`); return n; };

/** 比に応じて整数で配る（最大剰余法）。同じ剰余は order の先に端数を渡す。 */
function largestRemainder(total: number, weights: readonly number[], order: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (total * w) / sum);
  const shares = exact.map((x) => Math.floor(x + 1e-9));
  let rest = total - shares.reduce((a, b) => a + b, 0);
  const ranked = order.slice().sort((a, b) => (exact[b]! - shares[b]!) - (exact[a]! - shares[a]!) || order.indexOf(a) - order.indexOf(b));
  for (let k = 0; rest > 0; k++, rest--) shares[ranked[k % ranked.length]!]!++;
  return shares;
}
const orderOf = (n: number, remainderTo: 'first' | 'last') => Array.from({ length: n }, (_, i) => (remainderTo === 'first' ? i : n - 1 - i));

export function splitWeighted(total: number, weights: readonly number[], o: { remainderTo?: 'first' | 'last' } = {}): number[] {
  int(total, 'total');
  if (weights.length < 1 || weights.length > MAX_PEOPLE) throw new RangeError(`people must be 1..${MAX_PEOPLE}`);
  for (const w of weights) if (!(Number.isFinite(w) && w > 0)) throw new RangeError('weights must be positive finite numbers');
  return largestRemainder(total, weights, orderOf(weights.length, o.remainderTo ?? 'first'));
}
export const splitEven = (total: number, n: number, o: { remainderTo?: 'first' | 'last' } = {}): number[] => splitWeighted(total, Array.from({ length: int(n, 'n', 1) }, () => 1), o);

/** 集金額。unit 円に切り上げる。payer（添字）を指定すると、その人以外が切り上げ、payer が差額を負担して合計が一致する（surplus は 0）。 */
export function collect(shares: readonly number[], o: { unit?: number; payer?: number } = {}): { amounts: number[]; surplus: number } {
  const unit = int(o.unit ?? 1, 'unit', 1);
  const up = (x: number) => Math.ceil(x / unit) * unit;
  const total = shares.reduce((a, b) => a + int(b, 'share'), 0);
  const amounts = shares.map(up);
  if (o.payer === undefined) return { amounts, surplus: amounts.reduce((a, b) => a + b, 0) - total };
  if (!Number.isInteger(o.payer) || o.payer < 0 || o.payer >= shares.length) throw new RangeError('payer out of range');
  const others = amounts.reduce((a, b, i) => (i === o.payer ? a : a + b), 0);
  if (others > total) throw new RangeError('切り上げの合計が総額を超えます（unit が大きすぎます）');
  amounts[o.payer] = total - others;
  return { amounts, surplus: 0 };
}

export type SplitItem = { /** 品目の金額（数量をかけた後・税込）。 */ amount: number; /** 食べた人。省略・空は全員。 */ eaters?: readonly string[] };
export function splitByItems(items: readonly SplitItem[], people: readonly string[]): { shares: Record<string, number>; total: number } {
  if (people.length < 1 || people.length > MAX_PEOPLE) throw new RangeError(`people must be 1..${MAX_PEOPLE}`);
  if (new Set(people).size !== people.length) throw new RangeError('people must be unique');
  const shares: Record<string, number> = Object.fromEntries(people.map((p) => [p, 0]));
  let total = 0;
  items.forEach((it, idx) => {
    const amount = int(it.amount, 'amount');
    const who = it.eaters && it.eaters.length > 0 ? [...new Set(it.eaters)] : [...people];
    for (const w of who) if (!(w in shares)) throw new RangeError(`unknown person: ${w}`);
    const start = idx % who.length; // 端数の 1 円を最初にもらう人を品目ごとにずらす
    const order = who.map((_, i) => (i + start) % who.length);
    const part = largestRemainder(amount, who.map(() => 1), order);
    who.forEach((w, i) => { shares[w]! += part[i]!; });
    total += amount;
  });
  return { shares, total };
}
