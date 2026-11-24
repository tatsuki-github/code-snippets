import { describe, expect, it } from 'vitest';
import { createLoginThrottle, memoryThrottleStore, normalizeLogin } from './loginThrottle';

describe('createLoginThrottle', () => {
  it('無料の回数を過ぎると待ち時間が倍々に増え、上限で止まる', async () => {
    let t = 0;
    const th = createLoginThrottle({ freeAttempts: 2, baseDelayMs: 1000, maxDelayMs: 4000, now: () => t });
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      await th.fail('a@x.jp', '1.1.1.1');
      const d = await th.check('a@x.jp', '1.1.1.1');
      waits.push(d.allowed ? 0 : d.retryAfterMs);
      t += 10_000; // 待ち時間より長く空けて次を試す
    }
    expect(waits).toEqual([0, 0, 1000, 2000, 4000, 4000]); // 2 回までは待ちなし
  });

  it('表記ゆれは同じアカウント。成功で消えるが IP の失敗は残る', async () => {
    let t = 0;
    const th = createLoginThrottle({ freeAttempts: 1, now: () => t, ipMaxFailures: 3 });
    await th.fail(' A@X.JP ', 'ip1');
    await th.fail('a@x.jp', 'ip1');
    expect(await th.check('a@x.jp', 'ip2')).toMatchObject({ allowed: false, reason: 'account_delay' });
    await th.succeed('A@x.jp');
    expect(await th.check('a@x.jp', 'ip2')).toEqual({ allowed: true });
    await th.fail('b@x.jp', 'ip1'); // ip1 は 3 回目
    expect(await th.check('c@x.jp', 'ip1')).toMatchObject({ allowed: false, reason: 'ip_limited', retryAfterMs: 15 * 60_000 });
    expect(normalizeLogin('ＡＢＣ@x.jp')).toBe('abc@x.jp');
  });

  it('lockAfter 回でロックし、期限か管理者の解除で戻る', async () => {
    let t = 0;
    const th = createLoginThrottle({ freeAttempts: 100, lockAfter: 3, lockMs: 60_000, now: () => t });
    for (let i = 0; i < 3; i++) await th.fail('u', 'ip');
    expect(await th.check('u', 'ip')).toEqual({ allowed: false, retryAfterMs: 60_000, reason: 'account_locked' });
    t = 60_000;
    expect(await th.check('u', 'ip')).toEqual({ allowed: true });
    await th.fail('u', 'ip'); // 期限後も失敗回数は残っているので、すぐ再ロック
    expect((await th.check('u', 'ip')).allowed).toBe(false);
    await th.unlock('u');
    expect((await th.check('u', 'ip')).allowed).toBe(true);
  });

  it('resetAfterMs を過ぎた古い失敗は数え直す', async () => {
    let t = 0;
    const th = createLoginThrottle({ freeAttempts: 1, resetAfterMs: 1000, now: () => t }); // 2 回目の失敗から待つ
    await th.fail('u', 'ip');
    await th.fail('u', 'ip');
    expect((await th.check('u', 'ip')).allowed).toBe(false);
    t = 5000;
    await th.fail('u', 'ip'); // 古い失敗は忘れて 1 回目扱い
    expect(await th.check('u', 'ip')).toEqual({ allowed: true });
  });

  it('メモリの保存先は期限と上限件数を守る', () => {
    let t = 0;
    const s = memoryThrottleStore(() => t, 2);
    s.set('a', { failures: 1, lastFailureAt: 0 }, 100);
    s.set('b', { failures: 1, lastFailureAt: 0 }, 100);
    s.set('c', { failures: 1, lastFailureAt: 0 }, 100);
    expect(s.get('a')).toBeUndefined();
    t = 100;
    expect(s.get('b')).toBeUndefined();
  });
});
