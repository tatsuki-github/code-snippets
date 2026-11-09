import { describe, expect, it } from 'vitest';
import { planCharge, recommendPlan, tieredCharge, type Plan, type Tier } from '../scripts/catalog/biz-library/tieredPricing';

const electric: Tier[] = [{ upTo: 120, price: 30 }, { upTo: 300, price: 36 }, { upTo: null, price: 41 }];
describe('tieredCharge', () => {
  it('段階料金: 使用量を段階に分けてそれぞれの単価。段階の境は含む', () => {
    expect(tieredCharge(100, electric).charge).toBe(3000);
    expect(tieredCharge(120, electric).charge).toBe(3600);
    expect(tieredCharge(121, electric).charge).toBe(3600 + 36);
    expect(tieredCharge(300, electric).charge).toBe(3600 + 180 * 36);
    expect(tieredCharge(350, electric).charge).toBe(3600 + 6480 + 50 * 41);
    expect(tieredCharge(350, electric).breakdown.map((b) => b.qty)).toEqual([120, 180, 50]);
    expect(tieredCharge(0, electric)).toEqual({ charge: 0, billedUsage: 0, breakdown: [] });
  });
  it('全量料金: 到達した段階の単価を全部にかける', () => {
    expect(tieredCharge(100, electric, { mode: 'volume' }).charge).toBe(3000);
    expect(tieredCharge(121, electric, { mode: 'volume' }).charge).toBe(121 * 36);
    expect(tieredCharge(400, electric, { mode: 'volume' }).charge).toBe(400 * 41);
  });
  it('課金単位: 通話は 30 秒ごとに 22 円(61 秒は 90 秒)。0 秒は 0 円', () => {
    const call: Tier[] = [{ upTo: null, price: 22, per: 30 }];
    expect(tieredCharge(61, call, { block: 30 })).toMatchObject({ charge: 66, billedUsage: 90 });
    expect(tieredCharge(30, call, { block: 30 }).charge).toBe(22);
    expect(tieredCharge(1, call, { block: 30 }).charge).toBe(22);
    expect(tieredCharge(0, call, { block: 30 }).charge).toBe(0);
  });
  it('端数: 分数のまま最後に 1 回だけ処理する(段階ごとに丸めて足すと 1 円ずれる)', () => {
    const t: Tier[] = [{ upTo: 3, price: 1, per: 2 }, { upTo: null, price: 1, per: 3 }]; // 0.5 円/単位、その先は 1/3 円/単位
    // 3 単位 × 0.5 = 1.5、4 単位目 × 1/3 = 0.333 → 1.833
    expect(tieredCharge(4, t).charge).toBe(1);
    expect(tieredCharge(4, t, { rounding: 'ceil' }).charge).toBe(2);
    expect(tieredCharge(4, t, { rounding: 'round' }).charge).toBe(2);
    expect(tieredCharge(10, t).charge).toBe(Math.floor(1.5 + 7 / 3)); // 3.83 → 3
    // 1 単位目 0.5 + 残り 4 単位 2.0 = 2.5 → 2。段階ごとに四捨五入して足すと 1 + 2 = 3 になってしまう
    expect(tieredCharge(5, [{ upTo: 1, price: 1, per: 2 }, { upTo: null, price: 1, per: 2 }]).charge).toBe(2);
  });
  it('異常系: 段階の定義・使用量・課金単位', () => {
    expect(() => tieredCharge(1, [])).toThrow(RangeError);
    expect(() => tieredCharge(1, [{ upTo: 10, price: 1 }])).toThrow('last tier');
    expect(() => tieredCharge(1, [{ upTo: null, price: 1 }, { upTo: null, price: 2 }])).toThrow(RangeError);
    expect(() => tieredCharge(1, [{ upTo: 10, price: 1 }, { upTo: 5, price: 1 }, { upTo: null, price: 1 }])).toThrow('increasing');
    expect(() => tieredCharge(1, [{ upTo: null, price: -1 }])).toThrow(RangeError);
    expect(() => tieredCharge(1, [{ upTo: null, price: 1, per: 0 }])).toThrow(RangeError);
    expect(() => tieredCharge(-1, electric)).toThrow(RangeError);
    expect(() => tieredCharge(1.5, electric)).toThrow(RangeError);
    expect(() => tieredCharge(1, electric, { block: 0 })).toThrow(RangeError);
  });
  it('大きな使用量でも整数のまま', () => {
    expect(tieredCharge(10 ** 12, [{ upTo: null, price: 3, per: 7 }]).charge).toBe(Math.floor((10 ** 12 * 3) / 7));
  });
});

describe('planCharge / recommendPlan', () => {
  const small: Plan = { id: 'small', base: 1000, includedUsage: 3000, tiers: [{ upTo: null, price: 1, per: 2 }], cap: 3000 };
  const large: Plan = { id: 'large', base: 2800, includedUsage: 20000, tiers: [{ upTo: null, price: 1 }] };
  it('基本料に含まれる使用量・超過・頭打ち', () => {
    expect(planCharge(2000, small)).toEqual({ base: 1000, included: 3000, overUsage: 0, overage: 0, total: 1000, capped: false });
    expect(planCharge(5000, small)).toMatchObject({ overUsage: 2000, overage: 1000, total: 2000, capped: false });
    expect(planCharge(9000, small)).toMatchObject({ overage: 3000, total: 3000, capped: true }); // 4000 → 上限 3000
    expect(planCharge(8000, small)).toMatchObject({ overage: 2500, total: 3000, capped: true }); // 3500 → 上限 3000
    expect(planCharge(100000, large)).toMatchObject({ total: 2800 + 80000, capped: false });
  });
  it('プランの比較: 過去の使用量での合計が安い順。同額なら基本料が安いほう', () => {
    const r = recommendPlan([2000, 4000, 9000], [large, small]);
    expect(r.map((x) => [x.id, x.total])).toEqual([['small', 1000 + 1500 + 3000], ['large', 8400]]);
    expect(r[0]).toMatchObject({ perMonth: 1833, months: 3 });
    const tie = recommendPlan([0], [{ id: 'b', base: 500, tiers: [{ upTo: null, price: 1 }] }, { id: 'a', base: 500, tiers: [{ upTo: null, price: 1 }] }]);
    expect(tie.map((x) => x.id)).toEqual(['a', 'b']);
    expect(() => recommendPlan([], [small])).toThrow(RangeError);
    expect(() => recommendPlan([1], [])).toThrow(RangeError);
  });
  it('異常系: 上限が基本料より小さい・不正な含まれる使用量', () => {
    expect(() => planCharge(1, { ...small, cap: 500 })).toThrow(RangeError);
    expect(() => planCharge(1, { ...small, includedUsage: -1 })).toThrow(RangeError);
    expect(() => planCharge(-1, small)).toThrow(RangeError);
  });
});
