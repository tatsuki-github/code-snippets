import { describe, expect, it } from 'vitest';
import { holdsFor, waitForStable, waitUntil, WaitTimeoutError } from './waitUntil';

// 偽の時計: sleep した分だけ時刻が進む（実時間を使わない）
const fakeTime = () => {
  let t = 0;
  const sleeps: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => void (sleeps.push(ms), (t += ms)),
    sleeps,
    advance: (ms: number) => (t += ms),
  };
};

describe('waitUntil', () => {
  it('真の値が返ったらその値で終わる（false / null / undefined / 例外は待つ）', async () => {
    const ft = fakeTime();
    const seq: unknown[] = [false, null, undefined, 'throw', 0, { id: 1 }];
    let i = 0;
    const v = await waitUntil(
      () => {
        const x = seq[i++];
        if (x === 'throw') throw new Error('not yet');
        return x;
      },
      { now: ft.now, sleep: ft.sleep, intervalMs: 10 },
    );
    expect(v).toBe(0); // 0 は「まだ」ではない（件数 0 を待つ場合に使える）
    expect(i).toBe(5);
  });
  it('タイムアウトには最後の値・例外と回数を入れる', async () => {
    const ft = fakeTime();
    const err = await waitUntil(() => false, {
      now: ft.now,
      sleep: ft.sleep,
      timeoutMs: 100,
      intervalMs: 30,
      message: 'メール',
    }).catch((e) => e);
    expect(err).toBeInstanceOf(WaitTimeoutError);
    expect(err.message).toBe('メール 100ms 待っても条件を満たさなかった（5 回確認）。最後の値: false');
    expect(ft.sleeps).toEqual([30, 30, 30, 10]); // 最後はタイムアウトまでの残りだけ待つ
    const e2 = await waitUntil(
      () => {
        throw new TypeError('件数 0');
      },
      { now: ft.now, sleep: ft.sleep, timeoutMs: 10 },
    ).catch((e) => e);
    expect(e2.message).toContain('最後の例外: TypeError: 件数 0');
    expect(e2.lastError).toBeInstanceOf(TypeError);
  });
  it('backoff で間隔を延ばし、上限で止める', async () => {
    const ft = fakeTime();
    await waitUntil(() => false, {
      now: ft.now,
      sleep: ft.sleep,
      timeoutMs: 1000,
      intervalMs: 10,
      backoff: 2,
      maxIntervalMs: 100,
    }).catch(() => {});
    expect(ft.sleeps.slice(0, 6)).toEqual([10, 20, 40, 80, 100, 100]);
  });
  it('AbortSignal で止める', async () => {
    const ac = new AbortController();
    const ft = fakeTime();
    let n = 0;
    const p = waitUntil(
      () => {
        if (++n === 3) ac.abort(new Error('テスト終了'));
        return false;
      },
      { now: ft.now, sleep: ft.sleep, signal: ac.signal },
    );
    await expect(p).rejects.toThrow('テスト終了');
    expect(n).toBe(3);
  });
  it('本物のタイマーでも動く', async () => {
    let ready = false;
    setTimeout(() => (ready = true), 30);
    await expect(waitUntil(() => ready, { intervalMs: 5, timeoutMs: 2000 })).resolves.toBe(true);
  });
});

describe('holdsFor / waitForStable', () => {
  it('holdsFor は期間中ずっと成り立てば確認回数を返し、崩れたら時点つきで投げる', async () => {
    const ft = fakeTime();
    expect(
      await holdsFor(() => true, {
        now: ft.now,
        sleep: ft.sleep,
        durationMs: 100,
        intervalMs: 25,
      }),
    ).toBe(5);
    const ft2 = fakeTime();
    let n = 0;
    await expect(
      holdsFor(() => ++n < 3, {
        now: ft2.now,
        sleep: ft2.sleep,
        durationMs: 100,
        intervalMs: 10,
        message: '二重送信',
      }),
    ).rejects.toThrow('二重送信 20ms 時点で条件が崩れた（3 回目の確認）');
  });
  it('waitForStable は値が stableMs の間変わらなくなったら返す', async () => {
    const ft = fakeTime();
    const values = [1, 2, 3, 3, 3, 3, 3, 3];
    let i = 0;
    const v = await waitForStable(() => values[Math.min(i++, values.length - 1)], { now: ft.now, sleep: ft.sleep, intervalMs: 50, stableMs: 100 });
    expect(v).toBe(3);
  });
});
