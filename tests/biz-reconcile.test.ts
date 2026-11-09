import { describe, expect, it } from 'vitest';
import { findCombination, reconcile, type Rec } from '../scripts/catalog/biz-library/reconcile';

const R = (id: string, key: string | undefined, amount: number, date?: string, group?: string): Rec => ({ id, ...(key !== undefined ? { key } : {}), amount, ...(date ? { date } : {}), ...(group ? { group } : {}) });

describe('reconcile', () => {
  it('キーで突合: 一致・金額差・片方だけ', () => {
    const r = reconcile([R('o1', 'a', 1000), R('o2', 'b', 500), R('o3', 'c', 300)], [R('t1', 'a', 1000), R('t2', 'b', 450), R('t3', 'd', 700)]);
    expect(r.matched.map((p) => p.ours.id)).toEqual(['o1']);
    expect(r.mismatched.map((p) => [p.ours.id, p.diff])).toEqual([['o2', -50]]);
    expect(r.onlyOurs.map((x) => x.id)).toEqual(['o3']);
    expect(r.onlyTheirs.map((x) => x.id)).toEqual(['t3']);
    expect(r.totals).toEqual({ ours: 1800, theirs: 2150, diff: 350 });
  });
  it('許容額: 手数料の端数などの小さな差は一致に入れる', () => {
    const r = reconcile([R('o1', 'a', 1000)], [R('t1', 'a', 999)], { tolerance: 1 });
    expect(r.matched).toHaveLength(1);
    expect(r.matched[0]!.diff).toBe(-1);
    expect(reconcile([R('o1', 'a', 1000)], [R('t1', 'a', 998)], { tolerance: 1 }).mismatched).toHaveLength(1);
  });
  it('同じキーが同じ側に 2 件 → 重複として報告し、突合には使わない(どれを採るか決めない)', () => {
    const r = reconcile([R('o1', 'a', 1000)], [R('t1', 'a', 1000), R('t2', 'a', 1000), R('t3', 'b', 5)]);
    expect(r.duplicates).toEqual([{ side: 'theirs', key: 'a', records: [R('t1', 'a', 1000), R('t2', 'a', 1000)], others: [R('o1', 'a', 1000)] }]);
    expect(r.matched).toEqual([]);
    expect(r.onlyOurs).toEqual([]); // 相手が重複して送ってきたもの。「入金漏れ」ではなく重複として報告済み
    expect(r.onlyTheirs.map((x) => x.id)).toEqual(['t3']);
  });
  it('グループ(注文番号)の件数が両側で違えば二重請求の疑い。キーが違っても気づく', () => {
    const r = reconcile([R('o1', 'ch_1', 1000, undefined, 'ORD-1')], [R('t1', 'ch_1', 1000, undefined, 'ORD-1'), R('t2', 'ch_9', 1000, undefined, 'ORD-1')]);
    expect(r.groupMismatches).toEqual([{ group: 'ORD-1', ours: 1, theirs: 2, oursAmount: 1000, theirsAmount: 2000 }]);
    expect(r.onlyTheirs.map((x) => x.key)).toEqual(['ch_9']);
    // 片方にしか無い注文は「片方だけ」で報告済みなので、グループの食い違いには重ねて出さない
    const one = reconcile([R('o1', 'a', 1, undefined, 'ORD-1')], [R('t1', 'b', 1, undefined, 'ORD-2')]);
    expect(one.groupMismatches).toEqual([]);
    expect([one.onlyOurs.length, one.onlyTheirs.length]).toEqual([1, 1]);
  });
  it('fuzzy: キーが無いものを 金額 + 日付(±windowDays) で。1 対 1、近い日付を優先、同額が複数でも毎回同じ', () => {
    const ours = [R('o1', undefined, 5000, '2026-11-02'), R('o2', undefined, 5000, '2026-11-03')];
    const theirs = [R('t1', undefined, 5000, '2026-11-03'), R('t2', undefined, 5000, '2026-11-06')];
    const r = reconcile(ours, theirs, { fuzzy: true, windowDays: 3 });
    expect(r.matched.map((p) => [p.ours.id, p.theirs.id, p.how])).toEqual([['o1', 't1', 'fuzzy'], ['o2', 't2', 'fuzzy']].map((x) => x as [string, string, string]));
    // 入力の順を逆にしても同じ結果
    expect(reconcile([...ours].reverse(), [...theirs].reverse(), { fuzzy: true, windowDays: 3 })).toEqual(r);
    // 窓の外は組まない
    expect(reconcile([R('o1', undefined, 5000, '2026-11-02')], [R('t1', undefined, 5000, '2026-11-06')], { fuzzy: true, windowDays: 3 }).matched).toEqual([]);
    // 日付が片方にしか無ければ組まない。どちらも無ければ金額だけで組む
    expect(reconcile([R('o1', undefined, 5000, '2026-11-02')], [R('t1', undefined, 5000)], { fuzzy: true, windowDays: 3 }).matched).toEqual([]);
    expect(reconcile([R('o1', undefined, 5000)], [R('t1', undefined, 5000)], { fuzzy: true }).matched).toHaveLength(1);
    // fuzzy を付けなければ組まない
    expect(reconcile(ours, theirs).matched).toEqual([]);
  });
  it('返金(マイナス)も同じに扱う。空同士は空', () => {
    const r = reconcile([R('o1', 'r1', -300)], [R('t1', 'r1', -300)]);
    expect(r.matched).toHaveLength(1);
    expect(r.totals.diff).toBe(0);
    expect(reconcile([], []).totals).toEqual({ ours: 0, theirs: 0, diff: 0 });
  });
  it('異常系: 金額が整数でない・id 重複・不正な日付・不正な許容額', () => {
    expect(() => reconcile([R('o1', 'a', 1.5)], [])).toThrow(RangeError);
    expect(() => reconcile([R('o1', 'a', 1), R('o1', 'b', 2)], [])).toThrow('duplicate id');
    expect(() => reconcile([R('o1', 'a', 1, '2026-02-30')], [])).toThrow(RangeError);
    expect(() => reconcile([], [], { tolerance: -1 })).toThrow(RangeError);
    expect(() => reconcile([], [], { fuzzy: true, windowDays: -1 })).toThrow(RangeError);
  });
  it('入力の順に結果が左右されない', () => {
    const ours = [R('o1', 'a', 1), R('o2', 'b', 2), R('o3', 'c', 3)];
    const theirs = [R('t1', 'a', 1), R('t2', 'b', 9), R('t3', 'z', 4)];
    expect(reconcile([...ours].reverse(), [...theirs].reverse())).toEqual(reconcile(ours, theirs));
  });
});

describe('findCombination', () => {
  it('入金額に合う組み合わせ。一意なら ambiguous でない', () => {
    expect(findCombination(1800, [{ id: 'a', amount: 1000 }, { id: 'b', amount: 500 }, { id: 'c', amount: 300 }, { id: 'd', amount: 2000 }])).toEqual({ combos: [['a', 'b', 'c']], ambiguous: false });
    expect(findCombination(7, [{ id: 'a', amount: 3 }])).toEqual({ combos: [], ambiguous: false });
  });
  it('複数あれば ambiguous。件数の少ない組み合わせが先。入力の順に左右されない', () => {
    const items = [{ id: 'a', amount: 500 }, { id: 'b', amount: 500 }, { id: 'c', amount: 300 }, { id: 'd', amount: 200 }];
    const r = findCombination(1000, items);
    expect(r).toEqual({ combos: [['a', 'b'], ['a', 'c', 'd']], ambiguous: true });
    expect(findCombination(1000, [...items].reverse())).toEqual(r);
    expect(findCombination(1000, items, { limit: 1 }).combos).toEqual([['a', 'b']]);
  });
  it('異常系と上限', () => {
    expect(() => findCombination(0, [])).toThrow(RangeError);
    expect(() => findCombination(1, [{ id: 'a', amount: 0 }])).toThrow(RangeError);
    expect(() => findCombination(1, [{ id: 'a', amount: 1 }, { id: 'a', amount: 1 }])).toThrow('duplicate id');
    expect(() => findCombination(10, Array.from({ length: 25 }, (_, i) => ({ id: `i${i}`, amount: 1 })))).toThrow('too many');
    // 24 件でも現実的な時間で終わる
    const t0 = Date.now();
    findCombination(1_000_003, Array.from({ length: 24 }, (_, i) => ({ id: `i${i}`, amount: 1000 + i * 7 })));
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
