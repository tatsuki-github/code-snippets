import { describe, expect, it } from 'vitest';
import { MemoryInboxStore, businessKey, consumeOnce } from './idempotentConsumer';

describe('idempotentConsumer', () => {
  it('同じ ID は 2 回目から duplicate で handler を呼ばない', async () => {
    const s = new MemoryInboxStore();
    let n = 0;
    const h = async () => ++n;
    expect(await consumeOnce(s, 'm1', h)).toEqual({ status: 'processed', value: 1 });
    expect(await consumeOnce(s, 'm1', h)).toEqual({ status: 'duplicate' });
    expect(await consumeOnce(s, 'm2', h)).toEqual({ status: 'processed', value: 2 });
  });
  it('処理中の同時配信は片方だけ実行する', async () => {
    const s = new MemoryInboxStore();
    let n = 0;
    const slow = async () => { n++; await new Promise((r) => setTimeout(r, 10)); };
    const [a, b] = await Promise.all([consumeOnce(s, 'm', slow), consumeOnce(s, 'm', slow)]);
    expect([a.status, b.status].sort()).toEqual(['duplicate', 'processed']);
    expect(n).toBe(1);
  });
  it('handler が失敗したら記録を消して再スロー。次の配信でやり直せる', async () => {
    const s = new MemoryInboxStore();
    await expect(consumeOnce(s, 'm', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(s.size).toBe(0);
    expect(await consumeOnce(s, 'm', async () => 'ok')).toEqual({ status: 'processed', value: 'ok' });
  });
  it('処理中のまま落ちても、リースが切れたら別の配信が処理できる。完了は TTL まで有効', async () => {
    const s = new MemoryInboxStore(1000);
    let t = 0;
    const now = () => t;
    // processing のまま（complete も abort もされない）を再現
    expect(s.begin('m', 0, 100)).toBe(true);
    t = 50;
    expect(await consumeOnce(s, 'm', async () => 1, { now })).toEqual({ status: 'duplicate' });
    t = 100;
    expect(await consumeOnce(s, 'm', async () => 1, { now })).toEqual({ status: 'processed', value: 1 });
    t = 1099;
    expect(await consumeOnce(s, 'm', async () => 2, { now })).toEqual({ status: 'duplicate' });
    t = 1100;
    expect(await consumeOnce(s, 'm', async () => 2, { now })).toEqual({ status: 'processed', value: 2 });
  });
  it('空の ID は例外。businessKey はキー順に依らず同じ', async () => {
    await expect(consumeOnce(new MemoryInboxStore(), '', async () => 1)).rejects.toThrow();
    expect(businessKey({ b: 1, a: 'x y' })).toBe(businessKey({ a: 'x y', b: 1 }));
    expect(businessKey({ a: 'x y' })).toBe('a=x%20y');
  });
});
