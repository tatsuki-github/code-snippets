import { divideRound, type Rounding } from './lib/money';

/** 査定ルール(データ)。倍率はすべて万分率(10000 = 100%)の整数。版ごとに保存して、見積に版番号を残す。 */
export type Rules = {
  conditionBp: Record<string, number>;                  // 状態ランク → 相場に対する掛け率
  agingPerMonthBp: number; agingFloorBp: number;        // 経過月ごとの減価と、下限
  volume: { minQty: number; discountBp: number }[];     // 数量割引(minQty 以上で適用。最も大きい該当を 1 つ)
  tierMarkupBp: Record<string, number>;                 // 顧客区分ごとの上乗せ
  roundTo: number; rounding: Rounding; minPrice: number;
};
export function parseRules(x: unknown): Rules {
  const o = (x ?? {}) as Record<string, any>;
  const bp = (n: unknown, max = 100_000) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
  const map = (m: unknown, max?: number) => typeof m === 'object' && m !== null && !Array.isArray(m) && Object.keys(m).length > 0 && Object.values(m).every((n) => bp(n, max));
  if (!map(o.conditionBp, 20_000)) throw new RangeError('conditionBp は 0〜20000 の整数の表にしてください');
  if (!map(o.tierMarkupBp, 50_000)) throw new RangeError('tierMarkupBp は 0〜50000 の整数の表にしてください');
  if (!bp(o.agingPerMonthBp, 2_000) || !bp(o.agingFloorBp, 10_000)) throw new RangeError('agingPerMonthBp は 0〜2000、agingFloorBp は 0〜10000');
  if (!Array.isArray(o.volume) || o.volume.some((v: any) => !Number.isInteger(v?.minQty) || v.minQty < 1 || !bp(v?.discountBp, 5_000))) throw new RangeError('volume は { minQty >= 1, discountBp 0〜5000 } の配列にしてください');
  if (!Number.isInteger(o.roundTo) || o.roundTo < 1 || o.roundTo > 10_000 || !['round', 'floor', 'ceil', 'halfEven', 'halfDown'].includes(o.rounding) || !Number.isInteger(o.minPrice) || o.minPrice < 1) throw new RangeError('roundTo / rounding / minPrice が正しくありません');
  return { conditionBp: o.conditionBp, agingPerMonthBp: o.agingPerMonthBp, agingFloorBp: o.agingFloorBp, volume: [...o.volume].sort((a, b) => a.minQty - b.minQty), tierMarkupBp: o.tierMarkupBp, roundTo: o.roundTo, rounding: o.rounding, minPrice: o.minPrice };
}
export const DEFAULT_RULES: Rules = {
  conditionBp: { A: 10_000, B: 8_500, C: 6_500 }, agingPerMonthBp: 100, agingFloorBp: 5_000,
  volume: [{ minQty: 10, discountBp: 300 }, { minQty: 50, discountBp: 800 }], tierMarkupBp: { retail: 1_500, partner: 800 },
  roundTo: 10, rounding: 'halfEven', minPrice: 100,
};

export type Step = { rule: 'market' | 'condition' | 'aging' | 'volume' | 'tier' | 'rounding' | 'floor'; label: string; before: number; after: number };
export type Priced = { unitPrice: number; total: number; steps: Step[] };

/** 1 行の査定。どのルールで何円からいくらになったか(説明)を残す。すべて整数演算。 */
export function priceLine(r: Rules, i: { marketPrice: number; condition: string; ageMonths: number; qty: number; tier: string }): Priced {
  const cond = r.conditionBp[i.condition];
  const markup = r.tierMarkupBp[i.tier];
  if (cond === undefined) throw new RangeError(`状態ランク ${i.condition} は査定ルールにありません`);
  if (markup === undefined) throw new RangeError(`顧客区分 ${i.tier} は査定ルールにありません`);
  const steps: Step[] = [];
  let p = i.marketPrice;
  const apply = (rule: Step['rule'], label: string, bp: number) => { const after = divideRound(p * bp, 10_000, r.rounding); steps.push({ rule, label, before: p, after }); p = after; };
  steps.push({ rule: 'market', label: '相場', before: p, after: p });
  apply('condition', `状態 ${i.condition}`, cond);
  const agingBp = Math.max(r.agingFloorBp, 10_000 - r.agingPerMonthBp * i.ageMonths);
  if (agingBp !== 10_000) apply('aging', `経過 ${i.ageMonths} か月`, agingBp);
  const vol = [...r.volume].reverse().find((v) => i.qty >= v.minQty);
  if (vol) apply('volume', `数量 ${i.qty} 点(${vol.minQty} 点以上)`, 10_000 - vol.discountBp);
  if (markup !== 0) apply('tier', `顧客区分 ${i.tier}`, 10_000 + markup);
  const rounded = divideRound(p, r.roundTo, r.rounding) * r.roundTo;
  if (rounded !== p) steps.push({ rule: 'rounding', label: `${r.roundTo} 円単位`, before: p, after: rounded });
  p = rounded;
  if (p < r.minPrice) { steps.push({ rule: 'floor', label: `最低価格 ${r.minPrice} 円`, before: p, after: r.minPrice }); p = r.minPrice; }
  return { unitPrice: p, total: p * i.qty, steps };
}
