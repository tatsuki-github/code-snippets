import { describe, expect, it } from 'vitest';
import { estimateCacheCost, findCacheBusters, MAX_BREAKPOINTS, MODEL_CACHE, planBreakpoints } from './promptCachePlan';

describe('planBreakpoints', () => {
  it('変わらない部分の最後と共有の切れ目に置き、変わる区間より後ろには置かない', () => {
    const p = planBreakpoints([{ id: 'tools', tokens: 300 }, { id: 'system', tokens: 400, reuseBoundary: true }, { id: 'docs', tokens: 5000, reuseBoundary: true }, { id: 'q', tokens: 50, volatile: true }], 'claude-opus-5-5');
    expect(p).toEqual({ breakpoints: ['system', 'docs'], cachedPrefixTokens: 5700, uncachedTokens: 50, warnings: [] });
  });
  it('最小トークン数に届かない先頭には置かない（モデルごとに違う）', () => {
    const segs = [{ id: 'system', tokens: 700, reuseBoundary: true }, { id: 'docs', tokens: 2500 }];
    expect(planBreakpoints(segs, 'claude-opus-5-5').breakpoints).toEqual(['system', 'docs']); // 最小 512
    expect(planBreakpoints(segs, 'claude-sonnet-5').breakpoints).toEqual(['docs']); // 最小 1024
    const short = planBreakpoints(segs, 'claude-haiku-4-5'); // 最小 4096
    expect(short.breakpoints).toEqual([]);
    expect(short.warnings[0]).toMatch(/最小 4096 トークンに届かない/);
  });
  it('4 個までに絞り、最も長い先頭は必ず残す。変わる区間の後ろの固定部分を警告', () => {
    const segs = Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, tokens: 1000, reuseBoundary: true }));
    const p = planBreakpoints(segs, 'claude-opus-5-5');
    expect(p.breakpoints).toHaveLength(MAX_BREAKPOINTS);
    expect(p.breakpoints).toContain('s6');
    expect(p.warnings.join()).toMatch(/4 個に絞りました/);
    const w = planBreakpoints([{ id: 'a', tokens: 2000 }, { id: 'now', tokens: 10, volatile: true }, { id: 'fixed', tokens: 3000 }], 'claude-opus-5-5');
    expect(w.breakpoints).toEqual(['a']);
    expect(w.warnings[0]).toMatch(/変わる区間（now）の後ろに変わらない区間/);
    expect(planBreakpoints([{ id: 'a', tokens: 5000 }], 'unknown-model').warnings[0]).toMatch(/1024 として/);
  });
});

describe('estimateCacheCost', () => {
  it('書き込み 1.25 倍・読み取りはモデルの倍率で計算し、損益分岐の回数を返す', () => {
    // Opus 5.5: $4/MTok。100 万トークンを 10 回 → なし $40、あり 4×1.25 + 4×0.05×9 = 6.8
    expect(estimateCacheCost('claude-opus-5-5', 1_000_000, 10)).toEqual({ withoutCache: 40, withCache: 6.8, savings: 33.2, breakEvenRequests: 2 });
    // 1 時間の TTL は書き込み 2 倍: 4×2 + 4×0.05×9 = 9.8。2 回では 8.2 > 8 で損、3 回で得
    const h = estimateCacheCost('claude-opus-5-5', 1_000_000, 10, { ttl: '1h' });
    expect(h.withCache).toBe(9.8);
    expect(h.breakEvenRequests).toBe(3);
    expect(estimateCacheCost('claude-opus-5-5', 1_000_000, 2, { ttl: '1h' }).savings).toBeLessThan(0);
    expect(estimateCacheCost('claude-opus-5-5', 1_000_000, 3, { ttl: '1h' }).savings).toBeGreaterThan(0);
  });
  it('最小トークン数未満はキャッシュされない。1 回だけなら割増のぶん損', () => {
    expect(estimateCacheCost('claude-haiku-4-5', 3000, 100)).toMatchObject({ savings: 0, breakEvenRequests: Infinity });
    expect(estimateCacheCost('claude-opus-5-5', 1_000_000, 1).savings).toBe(-1);
    expect(() => estimateCacheCost('nope', 1, 1)).toThrow(RangeError);
    expect(estimateCacheCost('custom', 1_000_000, 2, { info: { inputPerMTok: 1, minTokens: 0, readMultiplier: 0.1 } }).withCache).toBe(1.35);
    for (const m of Object.values(MODEL_CACHE)) expect(m.readMultiplier).toBeLessThan(1);
  });
});

describe('findCacheBusters', () => {
  it('日時・UUID・Unix 時刻・リクエスト ID を見つけ、ふつうの数字は無視する', () => {
    const text = '現在 2026-11-24T09:15:02+09:00。受付 2026年11月24日 9時15分。id=550e8400-e29b-41d4-a716-446655440000 ts 1764000000 request_id: abcDEF123456 価格は 1200 円';
    expect(findCacheBusters(text).map((b) => b.kind)).toEqual(['datetime', 'date', 'uuid', 'timestamp', 'random-id']);
    expect(findCacheBusters('第 3 条 2026 年度の規程')).toEqual([]);
  });
});
