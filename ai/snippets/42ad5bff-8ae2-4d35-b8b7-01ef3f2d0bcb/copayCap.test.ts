import { describe, expect, it } from 'vitest';
import { CAP_BY_CATEGORY, copayment, manageCap, serviceCost } from './copayCap';

describe('copayCap', () => {
  it('総費用は 単位数 × 単価、円未満は切り捨て（浮動小数の誤差で 1 円ずれない）', () => {
    expect(serviceCost(1000, 10.84)).toBe(10840);
    expect(serviceCost(3, 10.84)).toBe(32); // 32.52
    expect(serviceCost(100, 10.1)).toBe(1010);
    expect(serviceCost(0, 10)).toBe(0);
  });
  it('単価は 1〜100 円で小数 2 桁まで、単位数は 0 以上の整数', () => {
    expect(() => serviceCost(1, 10.123)).toThrow(RangeError);
    expect(() => serviceCost(1, 0.5)).toThrow(RangeError);
    expect(() => serviceCost(1.5, 10)).toThrow(RangeError);
    expect(() => serviceCost(-1, 10)).toThrow(RangeError);
  });
  it('利用者負担は 1 割と月額上限の小さいほう。給付費は残り、上限で減らした額も返す', () => {
    expect(copayment(100_000, { cap: CAP_BY_CATEGORY.general1 })).toEqual({ total: 100_000, copay: 9300, benefit: 90_700, capped: 700 });
    expect(copayment(50_000, { cap: 9300 })).toEqual({ total: 50_000, copay: 5000, benefit: 45_000, capped: 0 });
  });
  it('上限 0（生活保護・低所得）は負担なし。負担割合は指定できる', () => {
    expect(copayment(10_000, { cap: CAP_BY_CATEGORY.welfare }).copay).toBe(0);
    expect(copayment(1000, { cap: 9999, ratePct: 20 }).copay).toBe(200);
    expect(copayment(1999, { cap: 9999 }).copay).toBe(199); // 端数切り捨て
    expect(() => copayment(1000, { cap: 100, ratePct: 101 })).toThrow(RangeError);
  });
  it('上限額管理: 合計が上限以内ならそのまま', () => {
    const r = manageCap([{ office: 'A', copay: 3000 }, { office: 'B', copay: 2000 }], 9300);
    expect(r.total).toBe(5000);
    expect(r.results.every((x) => x.reduced === 0)).toBe(true);
  });
  it('上限額管理: 超えるなら渡した順に上限の残りまで負担させ、合計は上限ちょうど', () => {
    const r = manageCap([{ office: 'A', copay: 5000 }, { office: 'B', copay: 6000 }], 9300);
    expect(r.results).toEqual([{ office: 'A', before: 5000, after: 5000, reduced: 0 }, { office: 'B', before: 6000, after: 4300, reduced: 1700 }]);
    expect(r.total).toBe(9300);
  });
  it('上限額管理: order で割り振りの順を変えられる（結果の並びは元のまま）', () => {
    const r = manageCap([{ office: 'A', copay: 5000 }, { office: 'B', copay: 6000 }], 9300, ['B', 'A']);
    expect(r.results.map((x) => [x.office, x.after])).toEqual([['A', 3300], ['B', 6000]]);
  });
  it('上限額管理: 事業所の重複・空・order の過不足は拒否する', () => {
    expect(() => manageCap([], 100)).toThrow(RangeError);
    expect(() => manageCap([{ office: 'A', copay: 1 }, { office: 'A', copay: 1 }], 100)).toThrow('duplicate');
    expect(() => manageCap([{ office: 'A', copay: 1 }, { office: 'B', copay: 1 }], 100, ['A'])).toThrow('order');
    expect(() => manageCap([{ office: 'A', copay: 1 }], 100, ['Z'])).toThrow('order');
  });
});
