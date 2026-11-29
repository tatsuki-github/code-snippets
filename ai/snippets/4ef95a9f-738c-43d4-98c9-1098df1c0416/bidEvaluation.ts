/**
 * 入札・見積比較の総合評価（価格点 + 技術点）。外部ライブラリ不要。金額は円の整数。
 * - 価格点 = 価格の配点 × 有効な応札の最低価格 ÷ その応札の価格（最低価格方式）、または 価格の配点 × (1 − 価格 ÷ 予定価格)（予定価格方式）。小数第 2 位に四捨五入
 * - 失格: 予定価格（上限）を超える応札、最低制限価格を下回る応札
 * - 総合点 = 価格点 + 技術点。同点は価格の安いほうが上位。それでも同じなら同順位
 */
export class BidError extends Error {}
const fail = (m: string): never => { throw new BidError(m); };

export type Bid = { id: string; price: number; /** 技術評価の点数（0〜technicalMax）。 */ technicalScore: number };
export type BidOptions = { priceMax: number; technicalMax: number; /** 予定価格（上限）。これを超える応札は失格。予定価格方式の価格点にも使う。 */ ceilingPrice?: number; /** 最低制限価格。これを下回る応札は失格。 */ floorPrice?: number; method?: 'lowest-ratio' | 'ceiling-ratio' };
export type BidRank = { id: string; rank: number; price: number; priceScore: number; technicalScore: number; total: number };
export type BidDisqualified = { id: string; reason: 'above-ceiling' | 'below-floor' };

const round2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

export function evaluateBids(bids: readonly Bid[], o: BidOptions): { ranking: BidRank[]; disqualified: BidDisqualified[] } {
  if (!(o.priceMax >= 0) || !(o.technicalMax >= 0) || !Number.isFinite(o.priceMax + o.technicalMax)) fail('配点は 0 以上の数で指定してください');
  const method = o.method ?? 'lowest-ratio';
  if (method === 'ceiling-ratio' && (!Number.isSafeInteger(o.ceilingPrice) || o.ceilingPrice! <= 0)) fail('予定価格方式には、予定価格（正の整数）が必要です');
  for (const [v, what] of [[o.ceilingPrice, '予定価格'], [o.floorPrice, '最低制限価格']] as const) if (v !== undefined && (!Number.isSafeInteger(v) || v <= 0)) fail(`${what} は正の整数（円）で指定してください`);
  const ids = new Set<string>();
  for (const b of bids) {
    if (!b.id || ids.has(b.id)) fail(`応札者 ID が空か重複しています: ${b.id}`);
    ids.add(b.id);
    if (!Number.isSafeInteger(b.price) || b.price <= 0) fail(`応札 ${b.id} の価格は正の整数（円）で指定してください`);
    if (!Number.isFinite(b.technicalScore) || b.technicalScore < 0 || b.technicalScore > o.technicalMax) fail(`応札 ${b.id} の技術点は 0〜${o.technicalMax} で指定してください`);
  }
  const disqualified: BidDisqualified[] = [];
  const valid: Bid[] = [];
  for (const b of bids) {
    if (o.ceilingPrice !== undefined && b.price > o.ceilingPrice) disqualified.push({ id: b.id, reason: 'above-ceiling' });
    else if (o.floorPrice !== undefined && b.price < o.floorPrice) disqualified.push({ id: b.id, reason: 'below-floor' });
    else valid.push(b);
  }
  const lowest = valid.length ? Math.min(...valid.map((b) => b.price)) : 0;
  const scored = valid.map((b) => {
    const priceScore = round2(method === 'lowest-ratio' ? (o.priceMax * lowest) / b.price : o.priceMax * (1 - b.price / o.ceilingPrice!));
    return { id: b.id, price: b.price, priceScore: Math.max(0, priceScore), technicalScore: b.technicalScore, total: 0 };
  });
  for (const s of scored) s.total = round2(s.priceScore + s.technicalScore);
  scored.sort((a, b) => b.total - a.total || a.price - b.price || (a.id < b.id ? -1 : 1));
  const ranking = scored.map((s, i) => {
    const prev = scored[i - 1];
    const tie = prev && prev.total === s.total && prev.price === s.price;
    return { ...s, rank: tie ? 0 : i + 1 };
  });
  for (let i = 0; i < ranking.length; i++) if (ranking[i]!.rank === 0) ranking[i]!.rank = ranking[i - 1]!.rank;
  return { ranking, disqualified };
}
