import { describe, expect, it } from 'vitest';
import { HlcClock, hlcCompare, hlcString, mergeRecords, threeWayMerge, visibleValues, type SyncRecord } from './syncMerge';

describe('syncMerge', () => {
  it('HLC: 時計が戻っても単調増加。同じミリ秒は counter で区別', () => {
    let t = 1000;
    const c = new HlcClock('a', () => t);
    const x = c.send(), y = c.send();
    expect(x).toMatchObject({ wall: 1000, counter: 0 });
    expect(y).toMatchObject({ wall: 1000, counter: 1 });
    t = 500; // 時計が戻った
    const z = c.send();
    expect(hlcCompare(z, y)).toBeGreaterThan(0);
    t = 2000;
    expect(c.send()).toMatchObject({ wall: 2000, counter: 0 });
  });
  it('HLC: 受信した時刻より後になる（進んだ時計の端末の更新に負けない）', () => {
    const a = new HlcClock('a', () => 5000), b = new HlcClock('b', () => 1000);
    const sent = a.send();
    const got = b.receive(sent);
    expect(hlcCompare(got, sent)).toBeGreaterThan(0);
    expect(hlcCompare(b.send(), sent)).toBeGreaterThan(0);
  });
  it('同時刻・同じ counter は node 名で順序が決まる（全端末で同じ結果）', () => {
    const p = { wall: 1, counter: 0, node: 'a' }, q = { wall: 1, counter: 0, node: 'b' };
    expect(hlcCompare(p, q)).toBeLessThan(0);
    expect(hlcString(p) < hlcString(q)).toBe(true);
  });
  const h = (wall: number, node = 'a', counter = 0) => ({ wall, counter, node });
  it('項目ごとの LWW: 別々の項目の変更は両方残り、同じ項目は新しい方', () => {
    const a: SyncRecord = { name: { value: '旧', at: h(1) }, phone: { value: 'A', at: h(5) } };
    const b: SyncRecord = { name: { value: '新', at: h(3, 'b') }, phone: { value: 'B', at: h(4, 'b') }, memo: { value: 'm', at: h(2, 'b') } };
    expect(visibleValues(mergeRecords(a, b))).toEqual({ name: '新', phone: 'A', memo: 'm' });
  });
  it('可換・冪等・結合的（順序や重複配信に依らず同じ結果）', () => {
    const r = (v: string, w: number, n: string): SyncRecord => ({ k: { value: v, at: h(w, n) } });
    const [x, y, z] = [r('x', 1, 'a'), r('y', 2, 'b'), r('z', 2, 'c')];
    expect(mergeRecords(x, y)).toEqual(mergeRecords(y, x));
    expect(mergeRecords(mergeRecords(x, y), z)).toEqual(mergeRecords(x, mergeRecords(y, z)));
    expect(mergeRecords(x, x)).toEqual(x);
    expect(mergeRecords(y, z).k!.value).toBe('z'); // 同時刻は node 'c' が勝つ
  });
  it('削除は墓石で伝わり、古い値の再送では復活しない。後からの編集で復活する', () => {
    const live: SyncRecord = { memo: { value: 'm', at: h(1) } };
    const del: SyncRecord = { memo: { value: null, at: h(2), deleted: true } };
    expect(visibleValues(mergeRecords(live, del))).toEqual({});
    expect(visibleValues(mergeRecords(del, live))).toEqual({});
    expect(visibleValues(mergeRecords(del, { memo: { value: 'again', at: h(3) } }))).toEqual({ memo: 'again' });
  });
  it('3 点マージ: 片方だけの変更は採用、同じ変更は 1 つ、別の値は競合', () => {
    const base = { title: '旧', note: 'a', tag: 'x' };
    const r = threeWayMerge(base, { title: '新A', note: 'a', tag: 'y' }, { title: '新B', note: 'b', tag: 'y' });
    expect(r.merged).toEqual({ title: '新B', note: 'b', tag: 'y' });
    expect(r.conflicts).toEqual([{ field: 'title', base: '旧', local: '新A', remote: '新B' }]);
    expect(threeWayMerge(base, { ...base, title: '新A' }, { ...base, title: '新B' }, 'local').merged.title).toBe('新A');
  });
  it('3 点マージ: 追加・削除・片方が削除して片方が編集（競合）', () => {
    const base = { a: 1, b: 2 };
    const r = threeWayMerge(base, { a: 1, c: 3 }, { a: 1, b: 2, d: 4 });
    expect(r.merged).toEqual({ a: 1, c: 3, d: 4 }); // b は local が削除、remote は未変更 → 削除
    expect(r.conflicts).toEqual([]);
    const k = threeWayMerge({ a: 1 }, {}, { a: 2 }, 'local');
    expect(k.conflicts).toHaveLength(1);
    expect(k.merged).toEqual({}); // prefer=local は削除側
    expect(threeWayMerge({ o: { x: 1 } }, { o: { x: 1 } }, { o: { x: 2 } }).merged).toEqual({ o: { x: 2 } }); // 入れ子は JSON 比較
  });
  it('node が空の時計は作れない', () => {
    expect(() => new HlcClock('')).toThrow();
  });
});
