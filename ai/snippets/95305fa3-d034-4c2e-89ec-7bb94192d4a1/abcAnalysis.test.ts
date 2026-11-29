import { describe, expect, it } from 'vitest';
import { AbcError, abcAnalysis } from './abcAnalysis';

const items = [{ id: 'P1', value: 5000 }, { id: 'P2', value: 3000 }, { id: 'P3', value: 1000 }, { id: 'P4', value: 500 }, { id: 'P5', value: 300 }, { id: 'P6', value: 200 }];

describe('abcAnalysis', () => {
  it('金額の大きい順に並べ、足す前の累積構成比（A: 80% 未満・B: 95% 未満・それ以降 C）でランクを付ける', () => {
    const r = abcAnalysis(items);
    expect(r.rows.map((x) => `${x.id}${x.rank}`)).toEqual(['P1A', 'P2A', 'P3B', 'P4B', 'P5C', 'P6C']);
    expect(r.rows.map((x) => Math.round(x.cumulativeShare))).toEqual([50, 80, 90, 95, 98, 100]);
    expect(r.total).toBe(10_000);
  });
  it('入力の順に依らない。同額は ID の順で決まる', () => {
    expect(abcAnalysis([...items].reverse()).rows.map((x) => x.id)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    expect(abcAnalysis([{ id: 'b', value: 1 }, { id: 'a', value: 1 }]).rows.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('1 品目で閾値を超えても、その品目は A（先頭は必ず A）', () => {
    const r = abcAnalysis([{ id: 'big', value: 900 }, { id: 'x', value: 60 }, { id: 'y', value: 40 }]);
    expect(r.rows.map((x) => x.rank)).toEqual(['A', 'B', 'C']);
  });
  it('ランクごとの品目数と金額の集計', () => {
    const { summary } = abcAnalysis(items);
    expect(summary).toEqual({ A: { items: 2, value: 8000 }, B: { items: 2, value: 1500 }, C: { items: 2, value: 500 } });
  });
  it('閾値は変更できる', () => {
    const r = abcAnalysis(items, { aUpTo: 50, bUpTo: 90 });
    expect(r.rows.map((x) => x.rank)).toEqual(['A', 'B', 'B', 'C', 'C', 'C']);
  });
  it('金額がすべて 0・品目なしでも落ちない（すべて C・空）', () => {
    expect(abcAnalysis([{ id: 'a', value: 0 }, { id: 'b', value: 0 }]).rows.map((x) => x.rank)).toEqual(['C', 'C']);
    expect(abcAnalysis([])).toEqual({ rows: [], total: 0, summary: { A: { items: 0, value: 0 }, B: { items: 0, value: 0 }, C: { items: 0, value: 0 } } });
  });
  it('不正な入力（負の金額・ID の重複・閾値の逆転）は拒否する', () => {
    expect(() => abcAnalysis([{ id: 'a', value: -1 }])).toThrow(AbcError);
    expect(() => abcAnalysis([{ id: 'a', value: 1 }, { id: 'a', value: 2 }])).toThrow('重複');
    expect(() => abcAnalysis(items, { aUpTo: 95, bUpTo: 80 })).toThrow('閾値');
    expect(() => abcAnalysis(items, { aUpTo: 80, bUpTo: 101 })).toThrow(AbcError);
    expect(() => abcAnalysis([{ id: 'a', value: NaN }])).toThrow(AbcError);
  });
});
