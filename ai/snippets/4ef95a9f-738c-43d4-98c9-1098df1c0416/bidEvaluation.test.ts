import { describe, expect, it } from 'vitest';
import { BidError, evaluateBids } from './bidEvaluation';

const bid = (id: string, price: number, technicalScore: number) => ({ id, price, technicalScore });
const opt = { priceMax: 30, technicalMax: 70 };

describe('bidEvaluation', () => {
  it('最低価格方式: 価格点 = 配点 × 最低価格 ÷ 価格。総合点 = 価格点 + 技術点の高い順', () => {
    const r = evaluateBids([bid('A', 1000, 60), bid('B', 900, 50)], opt);
    expect(r.ranking.map((x) => [x.id, x.rank, x.priceScore, x.total])).toEqual([['A', 1, 27, 87], ['B', 2, 30, 80]]);
  });
  it('価格点は小数第 2 位に四捨五入', () => {
    const r = evaluateBids([bid('A', 1100, 0), bid('B', 900, 0)], opt);
    expect(r.ranking.find((x) => x.id === 'A')!.priceScore).toBe(24.55); // 30 × 900 ÷ 1100 = 24.5454…
  });
  it('予定価格方式: 価格点 = 配点 × (1 − 価格 ÷ 予定価格)', () => {
    const r = evaluateBids([bid('A', 900, 50), bid('B', 600, 40)], { ...opt, method: 'ceiling-ratio', ceilingPrice: 1200 });
    expect(r.ranking.map((x) => [x.id, x.priceScore, x.total])).toEqual([['A', 7.5, 57.5], ['B', 15, 55]]);
  });
  it('予定価格を超える応札・最低制限価格を下回る応札は失格（順位に入れず、最低価格の計算からも除く）', () => {
    const r = evaluateBids([bid('A', 1000, 60), bid('low', 500, 70), bid('high', 2000, 70)], { ...opt, ceilingPrice: 1500, floorPrice: 800 });
    expect(r.disqualified).toEqual([{ id: 'low', reason: 'below-floor' }, { id: 'high', reason: 'above-ceiling' }]); // 入力の順
    expect(r.ranking).toHaveLength(1);
    expect(r.ranking[0]).toMatchObject({ id: 'A', priceScore: 30 }); // 失格した 500 円ではなく、有効な応札の最低価格が基準
  });
  it('同点は価格の安いほうが上位。価格も同じなら同順位', () => {
    const r = evaluateBids([bid('A', 1000, 50), bid('B', 800, 52.5)], { priceMax: 30, technicalMax: 70 });
    // A: 24 + 50 = 74、B: 30 + 52.5 = 82.5 → B が上
    expect(r.ranking.map((x) => x.id)).toEqual(['B', 'A']);
    const tie = evaluateBids([bid('X', 1000, 50), bid('Y', 1000, 50), bid('Z', 1000, 40)], opt);
    expect(tie.ranking.map((x) => [x.id, x.rank])).toEqual([['X', 1], ['Y', 1], ['Z', 3]]);
  });
  it('有効な応札がなければ、順位は空で失格だけを返す', () => {
    expect(evaluateBids([bid('A', 2000, 10)], { ...opt, ceilingPrice: 1000 })).toEqual({ ranking: [], disqualified: [{ id: 'A', reason: 'above-ceiling' }] });
    expect(evaluateBids([], opt)).toEqual({ ranking: [], disqualified: [] });
  });
  it('不正な入力（価格 0・技術点が配点超え・ID の重複・予定価格方式で予定価格なし）は拒否する', () => {
    expect(() => evaluateBids([bid('A', 0, 10)], opt)).toThrow(BidError);
    expect(() => evaluateBids([bid('A', 100, 71)], opt)).toThrow('技術点');
    expect(() => evaluateBids([bid('A', 100, 1), bid('A', 200, 1)], opt)).toThrow('重複');
    expect(() => evaluateBids([bid('A', 100, 1)], { ...opt, method: 'ceiling-ratio' })).toThrow('予定価格');
    expect(() => evaluateBids([bid('A', 100, 1)], { ...opt, floorPrice: -1 })).toThrow(BidError);
    expect(() => evaluateBids([bid('A', 1.5, 1)], opt)).toThrow(BidError);
  });
});
