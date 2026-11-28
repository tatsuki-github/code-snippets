import { describe, expect, it } from 'vitest';
import { TaggedCache, type L2 } from './taggedCache';

function setup(o: { maxEntries?: number; l2?: L2<string> } = {}) {
  let t = 0;
  const cache = new TaggedCache<string>({ ...o, now: () => t });
  let calls = 0;
  const loader = (v = 'v') => async () => `${v}${++calls}`;
  return { cache, loader, calls: () => calls, advance: (ms: number) => (t += ms) };
}

describe('taggedCache', () => {
  it('有効期限内は取得しない。期限ちょうどで再取得', async () => {
    const { cache, loader, calls, advance } = setup();
    expect(await cache.get('k', loader(), { ttlMs: 1000 })).toBe('v1');
    advance(999);
    expect(await cache.get('k', loader(), { ttlMs: 1000 })).toBe('v1');
    advance(1);
    expect(await cache.get('k', loader(), { ttlMs: 1000 })).toBe('v2');
    expect(calls()).toBe(2);
  });
  it('同時の呼び出しは取得 1 回に束ねる（スタンピード対策）。失敗は共有されるが、次は再試行できる', async () => {
    const { cache, calls } = setup();
    let n = 0;
    const slow = async () => { n++; await new Promise((r) => setTimeout(r, 10)); return 'x'; };
    expect(await Promise.all(Array.from({ length: 50 }, () => cache.get('k', slow, { ttlMs: 1000 })))).toEqual(Array(50).fill('x'));
    expect(n).toBe(1);
    const failing = async () => { throw new Error('down'); };
    await expect(cache.get('f', failing, { ttlMs: 1000 })).rejects.toThrow('down');
    expect(await cache.get('f', async () => 'ok', { ttlMs: 1000 })).toBe('ok');
    expect(calls()).toBe(0);
  });
  it('タグでまとめて無効化。消した数を返し、他のタグは残る', async () => {
    const { cache, loader, calls } = setup();
    await cache.get('a', loader(), { ttlMs: 1000, tags: ['t1', 'all'] });
    await cache.get('b', loader(), { ttlMs: 1000, tags: ['t1'] });
    await cache.get('c', loader(), { ttlMs: 1000, tags: ['t2'] });
    expect(await cache.invalidateTag('t1')).toBe(2);
    expect(await cache.invalidateTag('t1')).toBe(0);
    await cache.get('c', loader(), { ttlMs: 1000, tags: ['t2'] });
    expect(calls()).toBe(3); // c は残っていた
    await cache.get('a', loader(), { ttlMs: 1000, tags: ['t1'] });
    expect(calls()).toBe(4);
  });
  it('取得中に無効化されたら、その古い結果はキャッシュしない', async () => {
    const { cache } = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const p = cache.get('k', async () => { await gate; return 'old'; }, { ttlMs: 1000 });
    await cache.invalidate('k');
    release();
    expect(await p).toBe('old'); // 呼び出し元には返す
    expect(await cache.get('k', async () => 'fresh', { ttlMs: 1000 })).toBe('fresh');
  });
  it('期限切れ直後は古い値をすぐ返して裏で更新する（stale-while-revalidate）', async () => {
    const { cache, loader, calls, advance } = setup();
    const o = { ttlMs: 1000, staleMs: 500 };
    await cache.get('k', loader(), o);
    advance(1200);
    expect(await cache.get('k', loader(), o)).toBe('v1'); // 古い値
    await new Promise((r) => setTimeout(r, 0));
    expect(calls()).toBe(2);
    expect(await cache.get('k', loader(), o)).toBe('v2'); // 更新済み
    advance(5000);
    expect(await cache.get('k', loader(), o)).toBe('v3'); // 猶予も過ぎたら通常の再取得
  });
  it('件数の上限を超えたら古いものから追い出す', async () => {
    const { cache, loader } = setup({ maxEntries: 2 });
    for (const k of ['a', 'b', 'c']) await cache.get(k, loader(), { ttlMs: 1000, tags: [k] });
    expect(cache.size).toBe(2);
    expect(await cache.invalidateTag('a')).toBe(0); // 追い出された a のタグも掃除済み
  });
  it('2 段構成: L1 に無ければ L2 から読み、無効化は L2 にも及ぶ', async () => {
    const store = new Map<string, { value: string; expiresAt: number; tags: string[] }>();
    const l2: L2<string> = { get: async (k) => store.get(k), set: async (k, e) => { store.set(k, e); }, delete: async (k) => { store.delete(k); } };
    const a = setup({ l2 });
    await a.cache.get('k', a.loader('a'), { ttlMs: 1000, tags: ['t'] });
    expect(store.has('k')).toBe(true);
    const b = setup({ l2 }); // 別のプロセス（L1 は空）
    expect(await b.cache.get('k', b.loader('b'), { ttlMs: 1000 })).toBe('a1');
    expect(b.calls()).toBe(0);
    expect(await b.cache.invalidateTag('t')).toBe(1); // L2 から読み込んだ値にもタグが引き継がれる
    expect(store.has('k')).toBe(false); // L2 からも消える
  });
});
