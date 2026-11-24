import { describe, expect, it, vi } from 'vitest';
import { createAsyncCache } from './asyncCache';

describe('createAsyncCache', () => {
  it('同時の取得を 1 回にまとめ、TTL の間は再利用する', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `${k}@${t}`);
    const c = createAsyncCache<string>({ ttlMs: 100, now: () => t });
    const r = await Promise.all([c.get('a', loader), c.get('a', loader), c.get('a', loader)]);
    expect(r).toEqual(['a@0', 'a@0', 'a@0']);
    expect(loader).toHaveBeenCalledTimes(1);
    t = 99;
    expect(await c.get('a', loader)).toBe('a@0');
    t = 100;
    expect(await c.get('a', loader)).toBe('a@100'); // stale なしなら期限切れで取り直して待つ
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale の間は古い値をすぐ返して裏で 1 回だけ取り直し、失敗しても古い値を使い続ける', async () => {
    let t = 0;
    let n = 0;
    let failNext = false;
    const onError = vi.fn();
    const loader = async () => {
      if (failNext) throw new Error('db down');
      return ++n;
    };
    const c = createAsyncCache<number>({ ttlMs: 10, staleMs: 100, now: () => t, onError });
    expect(await c.get('k', loader)).toBe(1);
    t = 50;
    expect(await Promise.all([c.get('k', loader), c.get('k', loader)])).toEqual([1, 1]);
    await vi.waitFor(() => expect(c.peek('k')).toBe(2));
    expect(n).toBe(2); // 裏の取り直しは 1 回
    t = 70;
    failNext = true;
    expect(await c.get('k', loader)).toBe(2);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('k', expect.any(Error)));
    expect(c.peek('k')).toBe(2);
    t = 200; // ttl + stale を過ぎたら待って取り直す（失敗はそのまま投げる）
    await expect(c.get('k', loader)).rejects.toThrow('db down');
  });

  it('失敗はキャッシュせず、次の get で再試行する', async () => {
    let calls = 0;
    const c = createAsyncCache<string>({ ttlMs: 1000 });
    const flaky = async () => {
      if (++calls === 1) throw new Error('first');
      return 'ok';
    };
    await expect(c.get('x', flaky)).rejects.toThrow('first');
    expect(c.size()).toBe(0);
    expect(await c.get('x', flaky)).toBe('ok');
  });

  it('取得中に invalidate されたら、古い結果を書き戻さない', async () => {
    let release: ((v: string) => void) | undefined;
    const c = createAsyncCache<string>({ ttlMs: 1000 });
    const p = c.get('u:1', () => new Promise((r) => (release = r)));
    await vi.waitFor(() => expect(release).toBeTypeOf('function')); // loader は次のマイクロタスクで呼ばれる
    c.invalidate('u:1');
    release!('old');
    expect(await p).toBe('old'); // 待っていた呼び出しには返す
    expect(c.peek('u:1')).toBeUndefined();
    c.set('u:2', 'v2');
    c.set('u:3', 'v3');
    c.set('x:1', 'x');
    c.invalidatePrefix('u:');
    expect([c.peek('u:2'), c.peek('x:1')]).toEqual([undefined, 'x']);
  });

  it('LRU: 上限を超えたら最も長く使っていないキーを捨てる', async () => {
    const c = createAsyncCache<number>({ ttlMs: 1000, maxEntries: 2 });
    await c.get('a', async () => 1);
    await c.get('b', async () => 2);
    await c.get('a', async () => 99); // a を使う → b が最も古い
    await c.get('c', async () => 3);
    expect([c.peek('a'), c.peek('b'), c.peek('c')]).toEqual([1, undefined, 3]);
    c.clear();
    expect(c.size()).toBe(0);
  });
});
