import { describe, expect, it } from 'vitest';
import { PresenceTracker } from './presenceTracker';

const mk = () => new PresenceTracker({ awayAfterMs: 300_000, offlineAfterMs: 75_000 });

describe('presenceTracker', () => {
  it('初回のハートビートで online になり、イベントを返す。続けても変化なし', () => {
    const p = mk();
    expect(p.heartbeat('u', 0)).toEqual({ id: 'u', from: 'offline', to: 'online', at: 0 });
    expect(p.heartbeat('u', 30_000)).toBeNull();
    expect(p.status('u', 30_000)).toBe('online');
    expect(p.status('nobody', 0)).toBe('offline');
  });
  it('通信が途絶えると offline（境界ちょうどで切り替わる）', () => {
    const p = mk();
    p.heartbeat('u', 0);
    expect(p.status('u', 74_999)).toBe('online');
    expect(p.status('u', 75_000)).toBe('offline');
    expect(p.sweep(75_000)).toEqual([{ id: 'u', from: 'online', to: 'offline', at: 75_000 }]);
    expect(p.sweep(80_000)).toEqual([]); // 二重に通知しない
  });
  it('操作が無いまま生存通知だけ続くと away。操作すれば online に戻る', () => {
    const p = mk();
    p.heartbeat('u', 0);
    for (let t = 30_000; t <= 300_000; t += 30_000) p.heartbeat('u', t, { active: false });
    expect(p.status('u', 300_000)).toBe('away');
    expect(p.heartbeat('u', 330_000, { active: true })).toEqual({ id: 'u', from: 'away', to: 'online', at: 330_000 });
  });
  it('明示的な切断は即 offline。すでに offline なら何もしない', () => {
    const p = mk();
    p.heartbeat('u', 0);
    expect(p.disconnect('u', 5000)).toEqual({ id: 'u', from: 'online', to: 'offline', at: 5000 });
    expect(p.status('u', 5000)).toBe('offline');
    expect(p.disconnect('u', 6000)).toBeNull();
    expect(p.disconnect('zzz', 0)).toBeNull();
    expect(p.heartbeat('u', 10_000)?.to).toBe('online'); // 再接続
  });
  it('一覧は状態で絞れる。メタ情報を保持する', () => {
    const p = mk();
    p.heartbeat('a', 0, { meta: { device: 'phone' } });
    p.heartbeat('b', 60_000);
    expect(p.list(80_000).map((x) => [x.id, x.status])).toEqual([['a', 'offline'], ['b', 'online']]);
    expect(p.list(80_000, 'online').map((x) => x.id)).toEqual(['b']);
    expect(p.list(0)[0]!.meta).toEqual({ device: 'phone' });
  });
  it('古い offline の記録を掃除する。不正な設定は例外', () => {
    const p = mk();
    p.heartbeat('a', 0);
    p.sweep(100_000);
    expect(p.forgetOlderThan(1000, 100_000)).toBe(1);
    expect(p.list(100_000)).toEqual([]);
    expect(() => new PresenceTracker({ awayAfterMs: 0, offlineAfterMs: 1 })).toThrow(RangeError);
  });
});
