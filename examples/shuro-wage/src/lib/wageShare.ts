/**
 * 工賃・分配金の按分（就労継続支援 B 型の工賃、協同組合の出資配当、歩合の分配）。
 * - distributeWages: 分配する総額（プール）を作業時間に比例して分け、合計がちょうどプールに一致する（最大剰余法、同順位は id 順）。
 *   最低額（floor。B 型の最低工賃月額 3,000 円など）に満たない人は最低額まで引き上げ、その分を他の人から比例で減らす（引き上げで新たに最低額を割る人が出れば繰り返す）。
 *   プールが全員の最低額に足りなければ、全員を最低額とし、足りない額を shortfall に返す（事業所の持ち出しなど、呼び出し側が決める）
 * - unit: 支払う単位（円なら 1、10 円単位なら 10）。プールが単位の倍数でなければ、端数は carryover に返して来月へ繰り越す
 * - averageMonthlyWage: 平均工賃月額 = 年間の工賃総額 ÷ 年間の延べ利用者数（月ごとの利用者数の合計）
 * 金額は円などの整数、作業時間は分の整数。作業時間 0 の人には配らない（最低額も対象外）。
 */
export type Worker = { id: string; minutes: number };
export type WageResult = {
  shares: { id: string; amount: number }[];
  /** 最低額を満たすために足りなかった額（0 なら足りている） */
  shortfall: number;
  /** 単位に満たず分配しなかった端数 */
  carryover: number;
  /** 最低額に引き上げた人 */
  floored: string[];
};

function largestRemainder(total: number, weights: readonly { id: string; w: number }[], unit: number): Map<string, number> {
  const units = total / unit;
  const sum = weights.reduce((s, x) => s + x.w, 0);
  const out = new Map<string, number>();
  if (weights.length === 0) return out;
  const parts = weights.map((x) => {
    // 整数の割り算で厳密に（浮動小数の誤差を避ける）。units × w は 2^53 に収まる範囲を想定
    const exact = units * x.w;
    return { id: x.id, base: Math.floor(exact / sum), rem: exact % sum };
  });
  let left = units - parts.reduce((s, p) => s + p.base, 0);
  const order = [...parts].sort((a, b) => b.rem - a.rem || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const extra = new Set<string>();
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) extra.add(order[i]!.id);
  for (const p of parts) out.set(p.id, (p.base + (extra.has(p.id) ? 1 : 0)) * unit);
  return out;
}

export function distributeWages(pool: number, workers: readonly Worker[], o: { floor?: number; unit?: number } = {}): WageResult {
  const unit = o.unit ?? 1;
  const floor = o.floor ?? 0;
  if (!Number.isSafeInteger(pool) || pool < 0) throw new RangeError('pool must be a non-negative integer');
  if (!Number.isSafeInteger(unit) || unit < 1) throw new RangeError('unit must be a positive integer');
  if (!Number.isSafeInteger(floor) || floor < 0 || floor % unit !== 0) throw new RangeError('floor must be a non-negative multiple of unit');
  const ids = new Set<string>();
  for (const w of workers) {
    if (!Number.isSafeInteger(w.minutes) || w.minutes < 0) throw new RangeError(`minutes must be a non-negative integer: ${w.id}`);
    if (ids.has(w.id)) throw new RangeError(`duplicate worker id: ${w.id}`);
    ids.add(w.id);
  }
  const carryover = pool % unit;
  const distributable = pool - carryover;
  const active = workers.filter((w) => w.minutes > 0).map((w) => ({ id: w.id, w: w.minutes }));
  const result = new Map<string, number>(workers.map((w) => [w.id, 0]));
  const floored = new Set<string>();
  if (active.length === 0) return { shares: sortShares(result), shortfall: 0, carryover: pool, floored: [] };

  if (floor * active.length > distributable) {
    for (const a of active) result.set(a.id, floor);
    return { shares: sortShares(result), shortfall: floor * active.length - distributable, carryover, floored: active.map((a) => a.id).sort() };
  }
  const fixed = new Set<string>();
  let rest = distributable;
  for (;;) {
    const free = active.filter((a) => !fixed.has(a.id));
    const split = largestRemainder(rest, free, unit);
    const low = free.filter((a) => split.get(a.id)! < floor);
    if (low.length === 0) { for (const [id, v] of split) result.set(id, v); break; }
    for (const a of low) { fixed.add(a.id); floored.add(a.id); result.set(a.id, floor); rest -= floor; }
    if (free.length === low.length) break; // 全員が最低額（rest は 0 になっている）
  }
  return { shares: sortShares(result), shortfall: 0, carryover, floored: [...floored].sort() };
}
const sortShares = (m: Map<string, number>) => [...m].map(([id, amount]) => ({ id, amount })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** 平均工賃月額（円、小数点以下切り捨て）。monthlyUsers は月ごとの利用者数（その月に 1 日でも利用した人数）。 */
export function averageMonthlyWage(totalWages: number, monthlyUsers: readonly number[]): number {
  if (!Number.isSafeInteger(totalWages) || totalWages < 0) throw new RangeError('totalWages must be a non-negative integer');
  for (const n of monthlyUsers) if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('monthlyUsers must be non-negative integers');
  const person = monthlyUsers.reduce((s, n) => s + n, 0);
  return person === 0 ? 0 : Math.floor(totalWages / person);
}
