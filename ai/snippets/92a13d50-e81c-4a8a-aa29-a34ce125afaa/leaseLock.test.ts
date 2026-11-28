import { describe, expect, it } from 'vitest';
import { LockBusyError, LockLostError, MemoryLockStore, REDIS_LUA, isStaleToken, tryLock, withLock } from './leaseLock';

describe('leaseLock', () => {
  it('保有中は他者が取れず、期限が切れたら取れる。token は増え続ける', () => {
    const s = new MemoryLockStore();
    const a = tryLock(s, 'k', 'a', 1000, 0)!;
    expect(a.token).toBe(1);
    expect(tryLock(s, 'k', 'b', 1000, 999)).toBeNull();
    const b = tryLock(s, 'k', 'b', 1000, 1000)!; // ちょうど期限で取れる
    expect(b.token).toBe(2);
  });
  it('期限切れ後の古い持ち主は renew も release もできず、新しい持ち主を消さない', () => {
    const s = new MemoryLockStore();
    const a = tryLock(s, 'k', 'a', 1000, 0)!;
    const b = tryLock(s, 'k', 'b', 1000, 2000)!;
    expect(s.renew('k', 'a', a.token, 1000, 2001)).toBeNull();
    expect(s.release('k', 'a', a.token)).toBe(false);
    expect(s.renew('k', 'b', b.token, 1000, 2500)?.expiresAt).toBe(3500);
    expect(s.release('k', 'b', b.token)).toBe(true);
  });
  it('異なるキーは独立。ttl が不正なら例外', () => {
    const s = new MemoryLockStore();
    expect(tryLock(s, 'x', 'a', 10, 0)).not.toBeNull();
    expect(tryLock(s, 'y', 'b', 10, 0)).not.toBeNull();
    expect(() => tryLock(s, 'z', 'a', 0)).toThrow(RangeError);
    expect(() => tryLock(s, 'z', 'a', Number.NaN)).toThrow(RangeError);
  });
  it('withLock: 実行後に解放し、例外でも解放する。取れなければ LockBusyError', async () => {
    const s = new MemoryLockStore();
    let t = 0;
    expect(await withLock(s, 'k', 'a', 1000, async () => 'ok', () => t)).toBe('ok');
    await expect(withLock(s, 'k', 'a', 1000, async () => { throw new Error('boom'); }, () => t)).rejects.toThrow('boom');
    expect(tryLock(s, 'k', 'b', 1000, t)).not.toBeNull(); // 解放済み
    await expect(withLock(s, 'k', 'c', 1000, async () => 1, () => t)).rejects.toBeInstanceOf(LockBusyError);
  });
  it('withLock: 期限切れは assertHeld で検知、renew で延長、他者のロックは解放で消さない', async () => {
    const s = new MemoryLockStore();
    let t = 0;
    await expect(
      withLock(s, 'k', 'a', 1000, async ({ assertHeld }) => {
        t = 1500;
        assertHeld();
      }, () => t),
    ).rejects.toBeInstanceOf(LockLostError);
    t = 0;
    await withLock(s, 'k2', 'a', 1000, async ({ renew, assertHeld }) => {
      t = 900;
      expect(renew().expiresAt).toBe(1900);
      t = 1500;
      assertHeld();
    }, () => t);
    // a の処理中に期限が切れて b が取得 → a の finally は b のロックを消さない
    t = 0;
    await withLock(s, 'k3', 'a', 1000, async () => {
      t = 1000;
      tryLock(s, 'k3', 'b', 1000, t);
    }, () => t);
    expect(tryLock(s, 'k3', 'c', 1000, t)).toBeNull();
  });
  it('フェンシング: 古い token は stale', () => {
    expect(isStaleToken(5, 4)).toBe(true);
    expect(isStaleToken(5, 5)).toBe(false);
    expect(isStaleToken(5, 6)).toBe(false);
  });
  it('Redis 用の Lua が 3 本ある', () => {
    expect(Object.keys(REDIS_LUA)).toEqual(['acquire', 'renew', 'release']);
    expect(REDIS_LUA.acquire).toContain('pexpire');
  });
});
