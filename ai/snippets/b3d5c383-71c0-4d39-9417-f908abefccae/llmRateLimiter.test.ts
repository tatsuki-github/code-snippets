import { describe, expect, it } from 'vitest';
import { createLlmRateLimiter } from './llmRateLimiter';

/** 仮想の時計: sleep は時計を進めるだけ */
const clock = () => {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms), get t() { return t; } };
};

describe('createLlmRateLimiter', () => {
  it('リクエスト数の上限を超えると、回復するまで待つ', async () => {
    const c = clock();
    const lim = createLlmRateLimiter({ requestsPerMinute: 2, inputTokensPerMinute: 1e9, outputTokensPerMinute: 1e9 }, c);
    await lim.acquire({ inputTokens: 1, outputTokens: 1 });
    await lim.acquire({ inputTokens: 1, outputTokens: 1 });
    expect(c.t).toBe(0);
    const t = await lim.acquire({ inputTokens: 1, outputTokens: 1 });
    expect(c.t).toBe(30_000); // 1 件分（60 秒 / 2）の回復を待つ
    expect(t.waitedMs).toBe(30_000);
  });

  it('トークンの見積もりを予約し、精算で差を戻す（多く使えば差し引く）', async () => {
    const c = clock();
    const lim = createLlmRateLimiter({ requestsPerMinute: 100, inputTokensPerMinute: 60_000, outputTokensPerMinute: 6_000 }, c);
    const a = await lim.acquire({ inputTokens: 10_000, outputTokens: 4_000 });
    expect(lim.snapshot().outputTokens.level).toBe(2_000);
    a.settle({ inputTokens: 12_000, outputTokens: 1_000 });
    expect(lim.snapshot()).toMatchObject({ inputTokens: { level: 48_000 }, outputTokens: { level: 5_000 } });
    a.settle({ outputTokens: 0 }); // 2 回目は無視
    expect(lim.snapshot().outputTokens.level).toBe(5_000);
    const b = await lim.acquire({ inputTokens: 1000, outputTokens: 1000 });
    b.cancel();
    expect(lim.snapshot()).toMatchObject({ requests: { level: 99 }, outputTokens: { level: 5_000 } });
  });

  it('到着順に通す（大きな依頼のあとの小さな依頼は追い越さない）。上限より大きい依頼も満タンで通す', async () => {
    const c = clock();
    const lim = createLlmRateLimiter({ requestsPerMinute: 1000, inputTokensPerMinute: 1000, outputTokensPerMinute: 1e9 }, c);
    await lim.acquire({ inputTokens: 1000, outputTokens: 0 });
    const order: string[] = [];
    await Promise.all([
      lim.acquire({ inputTokens: 900, outputTokens: 0 }).then(() => order.push(`big@${c.t}`)),
      lim.acquire({ inputTokens: 10, outputTokens: 0 }).then(() => order.push(`small@${c.t}`)),
    ]);
    expect(order[0]!.startsWith('big')).toBe(true);
    expect(order).toEqual([`big@54000`, `small@54600`]);
    await lim.acquire({ inputTokens: 5000, outputTokens: 0 }); // 上限 1000 を超える依頼
    expect(c.t).toBe(114_600); // 空になった 54.6 秒から満タンまで 60 秒
  });

  it('応答ヘッダーで残量・上限を合わせ、retry-after の間は止める', async () => {
    const c = clock();
    const lim = createLlmRateLimiter({ requestsPerMinute: 100, inputTokensPerMinute: 100_000, outputTokensPerMinute: 10_000 }, c);
    lim.updateFromHeaders(new Headers({ 'anthropic-ratelimit-requests-limit': '50', 'anthropic-ratelimit-requests-remaining': '3', 'anthropic-ratelimit-input-tokens-remaining': '200000' }));
    expect(lim.snapshot()).toMatchObject({ requests: { level: 3, capacity: 50 }, inputTokens: { level: 100_000 } }); // 残量は増やさない
    lim.updateFromHeaders(new Headers({ 'retry-after': '20' }));
    await lim.acquire({ inputTokens: 1, outputTokens: 1 });
    expect(c.t).toBe(20_000);
    lim.pause(-5);
    lim.pause(NaN);
    expect(() => createLlmRateLimiter({ requestsPerMinute: 0, inputTokensPerMinute: 1, outputTokensPerMinute: 1 })).toThrow(RangeError);
  });
});
