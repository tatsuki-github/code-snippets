import { describe, expect, it } from 'vitest';
import { collectSearchAnalytics } from './searchConsoleRows';

const row = (n: number) => ({ keys: ['q' + n], clicks: n, impressions: n * 10, ctr: 0.1, position: 3 });

describe('searchConsoleRows', () => {
  it('rowLimit に満たないページが来るまで取得して連結する（startRow は rowLimit ずつ進む）', async () => {
    const calls: { startRow: number; rowLimit: number }[] = [];
    const pages = [[row(1), row(2)], [row(3)]];
    const r = await collectSearchAnalytics(async (req) => { calls.push(req); return { rows: pages[calls.length - 1] }; }, { rowLimit: 2 });
    expect(r.map((x) => x.clicks)).toEqual([1, 2, 3]);
    expect(calls).toEqual([{ startRow: 0, rowLimit: 2 }, { startRow: 2, rowLimit: 2 }]);
  });
  it('rows が無い（0 件）ページは空として扱う', async () => {
    expect(await collectSearchAnalytics(async () => ({}))).toEqual([]);
  });
  it('ちょうど rowLimit 件のページの次に空ページが来て終わる', async () => {
    let n = 0;
    const r = await collectSearchAnalytics(async () => ({ rows: n++ === 0 ? [row(1)] : [] }), { rowLimit: 1 });
    expect(r).toHaveLength(1);
    expect(n).toBe(2);
  });
  it('最終ページに到達しないまま maxPages に達したら、打ち切りと分かるよう例外にする', async () => {
    await expect(collectSearchAnalytics(async () => ({ rows: [row(1)] }), { rowLimit: 1, maxPages: 3 })).rejects.toThrow('pagination limit reached');
  });
  it('rowLimit を超える行・数値でない行・不正な設定は拒否する', async () => {
    await expect(collectSearchAnalytics(async () => ({ rows: [row(1), row(2)] }), { rowLimit: 1 })).rejects.toThrow(TypeError);
    await expect(collectSearchAnalytics(async () => ({ rows: [{ ...row(1), clicks: NaN }] }))).rejects.toThrow('Invalid Search Console row');
    await expect(collectSearchAnalytics(async () => ({}), { rowLimit: 25_001 })).rejects.toThrow(RangeError);
    await expect(collectSearchAnalytics(async () => ({}), { maxPages: 0 })).rejects.toThrow(RangeError);
  });
});
