import { describe, expect, it } from 'vitest';
import { DataLoader } from './dataLoader';

const make = (o: ConstructorParameters<typeof DataLoader<number, string>>[1] = {}) => {
  const batches: number[][] = [];
  const loader = new DataLoader<number, string>(async (keys) => { batches.push([...keys]); return keys.map((k) => (k < 0 ? new Error(`bad ${k}`) : `v${k}`)); }, o);
  return { loader, batches };
};

describe('dataLoader', () => {
  it('同じ瞬間の取得を 1 回にまとめ、結果を各呼び出しへ返す', async () => {
    const { loader, batches } = make();
    expect(await Promise.all([loader.load(1), loader.load(2), loader.load(3)])).toEqual(['v1', 'v2', 'v3']);
    expect(batches).toEqual([[1, 2, 3]]);
  });
  it('同じキーは 1 回だけ取り、結果はキャッシュされる', async () => {
    const { loader, batches } = make();
    await Promise.all([loader.load(1), loader.load(1), loader.load(2)]);
    await loader.load(1);
    expect(batches).toEqual([[1, 2]]);
    loader.clear(1);
    await loader.load(1);
    expect(batches).toEqual([[1, 2], [1]]);
    loader.clear();
    await loader.load(2);
    expect(batches.length).toBe(3);
  });
  it('await を挟んだ別の瞬間は別のまとめ取りになる', async () => {
    const { loader, batches } = make();
    await loader.load(1);
    await loader.load(2);
    expect(batches).toEqual([[1], [2]]);
  });
  it('maxBatch で分割する', async () => {
    const { loader, batches } = make({ maxBatch: 2 });
    await Promise.all([1, 2, 3, 4, 5].map((k) => loader.load(k)));
    expect(batches).toEqual([[1, 2], [3, 4], [5]]);
  });
  it('一部のキーの失敗はそのキーだけ reject。失敗はキャッシュされず次は再取得', async () => {
    const { loader, batches } = make();
    const [a, b] = await Promise.allSettled([loader.load(1), loader.load(-1)]);
    expect(a).toEqual({ status: 'fulfilled', value: 'v1' });
    expect(b.status).toBe('rejected');
    await loader.load(-1).catch(() => {});
    expect(batches).toEqual([[1, -1], [-1]]);
  });
  it('loadMany は失敗を Error として返す', async () => {
    const { loader } = make();
    const r = await loader.loadMany([1, -2]);
    expect(r[0]).toBe('v1');
    expect(r[1]).toBeInstanceOf(Error);
  });
  it('batchFn の例外・件数の不一致は、そのまとめの全キーが reject', async () => {
    const boom = new DataLoader<number, string>(async () => { throw new Error('db down'); });
    await expect(Promise.all([boom.load(1), boom.load(2)])).rejects.toThrow('db down');
    const short = new DataLoader<number, string>(async () => ['only one']);
    await expect(Promise.all([short.load(1), short.load(2)])).rejects.toThrow('件数が合いません');
  });
  it('キャッシュを切れる。オブジェクトのキーは keyOf で比較', async () => {
    const { loader, batches } = make({ cache: false });
    await loader.load(1); await loader.load(1);
    expect(batches).toEqual([[1], [1]]);
    const calls: { id: number }[][] = [];
    const objs = new DataLoader<{ id: number }, number>(async (ks) => { calls.push(ks); return ks.map((k) => k.id); }, { keyOf: (k) => String(k.id) });
    await Promise.all([objs.load({ id: 1 }), objs.load({ id: 1 })]);
    expect(calls[0]).toHaveLength(1);
  });
});
