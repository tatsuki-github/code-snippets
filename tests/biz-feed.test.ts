import { describe, expect, it } from 'vitest';
import { diffFeed, type FeedItem } from '../scripts/catalog/biz-library/feedDiff';

const prev = (n: number, base = 10_000) => new Map(Array.from({ length: n }, (_, i) => [`K${i}`, base + i * 100] as [string, number]));
const same = (m: Map<string, number>, g = 'g'): FeedItem[] => [...m].map(([key, price]) => ({ key, price, group: g }));

describe('feedDiff', () => {
  it('追加・変更・削除・変更なしに分類し、変更は前回比を返す', () => {
    const p = new Map([['A', 1000], ['B', 2000], ['C', 3000]]);
    const d = diffFeed(p, [{ key: 'A', price: 1000 }, { key: 'B', price: 2200 }, { key: 'D', price: 500 }]);
    expect(d.added).toEqual([{ key: 'D', price: 500 }]);
    expect(d.changed).toEqual([{ key: 'B', before: 2000, after: 2200, ratio: 0.1 }]);
    expect(d.removed).toEqual([{ key: 'C', before: 3000 }]);
    expect(d.unchanged).toBe(1);
    expect(d.anomalies).toEqual([]);
    expect(d.blocked).toBe(false);
  });
  it('価格の欠損・0・負・小数は error で、削除にも数えない(読めなかっただけ)', () => {
    const p = new Map([['A', 1000], ['B', 2000]]);
    const d = diffFeed(p, [{ key: 'A', price: null }, { key: 'B', price: -5 }, { key: 'C', price: 1.5 }, { key: 'E', price: 0 }]);
    expect(d.anomalies.map((a) => [a.key, a.kind, a.severity])).toEqual([['A', 'invalid_price', 'error'], ['B', 'invalid_price', 'error'], ['C', 'invalid_price', 'error'], ['E', 'invalid_price', 'error']]);
    expect(d.removed).toEqual([]);
    expect(d.added).toEqual([]);
    expect(d.blocked).toBe(true);
  });
  it('重複キーは両方とも取り込み対象から外し、error にする', () => {
    const d = diffFeed(new Map([['A', 1000]]), [{ key: 'A', price: 1000 }, { key: 'A', price: 9999 }, { key: 'B', price: 100 }]);
    expect(d.anomalies).toEqual([expect.objectContaining({ key: 'A', kind: 'duplicate_key', severity: 'error' })]);
    expect(d.changed).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(d.added).toEqual([{ key: 'B', price: 100 }]);
  });
  it('急変は warning(30% 超)。ちょうど 30% は対象外、しきい値は変更できる', () => {
    const p = new Map([['A', 1000], ['B', 1000]]);
    const d = diffFeed(p, [{ key: 'A', price: 1300 }, { key: 'B', price: 1301 }]);
    expect(d.anomalies.map((a) => [a.key, a.kind])).toEqual([['B', 'jump']]);
    expect(d.blocked).toBe(false);
    expect(diffFeed(p, [{ key: 'A', price: 1300 }], { maxChangeRatio: 0.2 }).anomalies).toHaveLength(1);
    expect(diffFeed(p, [{ key: 'A', price: 700 }]).anomalies).toEqual([]); // 下落もちょうど -30% は対象外
    expect(diffFeed(p, [{ key: 'A', price: 690 }]).anomalies[0]!.message).toContain('-31.0%');
  });
  it('桁違いの価格(100 円の商品が 10,000 円)を同じグループ内の外れ値として検知。更新されていない行は指摘しない', () => {
    const p = prev(10);
    const items = same(p);
    items[3] = { key: 'K3', price: 130_000, group: 'g' }; // 10,300 → 130,000
    const d = diffFeed(p, items, { maxChangeRatio: 100 });
    expect(d.anomalies.map((a) => [a.key, a.kind])).toEqual([['K3', 'outlier']]);
    // 同じ価格が据え置きで残っている場合は、既に承認された値なので毎回は指摘しない
    const p2 = new Map(p).set('K3', 130_000);
    expect(diffFeed(p2, items).anomalies).toEqual([]);
  });
  it('外れ値の判定は、グループの件数が少ない・価格が全て同じ・グループ指定なしのときは行わない', () => {
    const few = new Map([['A', 100], ['B', 100], ['C', 100]]);
    expect(diffFeed(few, [{ key: 'A', price: 100, group: 'g' }, { key: 'B', price: 100, group: 'g' }, { key: 'C', price: 100_000, group: 'g' }], { maxChangeRatio: 1e9 }).anomalies).toEqual([]);
    const flat = new Map(Array.from({ length: 8 }, (_, i) => [`K${i}`, 500] as [string, number]));
    const items = same(flat); items[0] = { key: 'K0', price: 50_000, group: 'g' };
    expect(diffFeed(flat, items, { maxChangeRatio: 1e9 }).anomalies.map((a) => a.kind)).toEqual(['outlier']); // 全て同じ価格の中の 1 件は、MAD=0 でも平均偏差で検知する
    const noGroup = items.map(({ group: _g, ...r }) => r);
    expect(diffFeed(flat, noGroup, { maxChangeRatio: 1e9 }).anomalies).toEqual([]);
  });
  it('グループごとに別々に判定する(高額なカテゴリの価格を安いカテゴリの外れ値にしない)', () => {
    const p = new Map<string, number>(); const items: FeedItem[] = [];
    for (let i = 0; i < 6; i++) { p.set(`C${i}`, 1_000); items.push({ key: `C${i}`, price: 1_000 + i * 10, group: 'cheap' }); p.set(`E${i}`, 1_000_000); items.push({ key: `E${i}`, price: 1_000_000 + i * 1000, group: 'expensive' }); }
    expect(diffFeed(p, items, { maxChangeRatio: 1 }).anomalies).toEqual([]);
  });
  it('前回の 20% 超が無くなっていたらファイルの欠けを疑って error(前回が 10 件未満なら見ない)', () => {
    const p = prev(20);
    const half = same(p).slice(0, 10);
    const d = diffFeed(p, half);
    expect(d.anomalies).toEqual([expect.objectContaining({ key: '*', kind: 'mass_removal', severity: 'error' })]);
    expect(d.blocked).toBe(true);
    expect(d.removed).toHaveLength(10);
    expect(diffFeed(prev(5), same(prev(5)).slice(0, 2)).blocked).toBe(false);
    expect(diffFeed(p, same(p).slice(0, 17)).blocked).toBe(false); // 15% の削除は通常の入れ替わり
  });
  it('空のファイル: 前回が 10 件以上なら mass_removal、前回も空なら何もない', () => {
    expect(diffFeed(prev(12), []).blocked).toBe(true);
    expect(diffFeed(new Map(), [])).toMatchObject({ added: [], changed: [], removed: [], unchanged: 0, blocked: false });
  });
});
