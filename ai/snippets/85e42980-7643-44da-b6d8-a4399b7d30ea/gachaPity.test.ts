import { describe, expect, it } from 'vitest';
import { PityError, expectation, pull, rateAt, type PityState } from './gachaPity';

// シード付きの乱数（mulberry32）。本番はサーバー側の安全な乱数を使う
const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const cfg = { baseRate: 0.006, softStart: 74, softStep: 0.06, hardPity: 90 };

describe('gachaPity', () => {
  it('確率: 基本 → ソフト天井で段階的に上がる → ハード天井で 1', () => {
    expect(rateAt(0, cfg)).toBe(0.006);
    expect(rateAt(72, cfg)).toBe(0.006); // 73 回目まで基本
    expect(rateAt(73, cfg)).toBeCloseTo(0.066, 12); // 74 回目から +0.06 ずつ
    expect(rateAt(74, cfg)).toBeCloseTo(0.126, 12);
    expect(rateAt(88, cfg)).toBeCloseTo(0.966, 12); // 89 回目: 0.006 + 16×0.06
    expect(rateAt(89, cfg)).toBe(1); // 90 回目は必ず
  });
  it('ソフト天井が無ければ、ハード天井の回まで基本確率', () => {
    expect(rateAt(88, { baseRate: 0.01, hardPity: 90 })).toBe(0.01);
    expect(rateAt(89, { baseRate: 0.01, hardPity: 90 })).toBe(1);
  });
  it('どんな乱数でも、hardPity 回以内に必ず当たる（最悪の乱数 0.9999）', () => {
    let state: PityState = { misses: 0, guaranteedFeatured: false };
    let n = 0, won = false;
    while (!won) { const r = pull(state, cfg, () => 0.9999); state = r.state; won = r.won; n++; }
    expect(n).toBeLessThanOrEqual(90);
  });
  it('当たったら外れの連続は 0 に戻る。外れると 1 増える', () => {
    expect(pull({ misses: 5, guaranteedFeatured: false }, cfg, () => 0.9999).state.misses).toBe(6);
    expect(pull({ misses: 5, guaranteedFeatured: false }, cfg, () => 0).state.misses).toBe(0);
  });
  it('ピックアップ: 当たりのうち featuredRate の割合。外した次の当たりは確定', () => {
    // rand: 1 回目 0（当たり）、2 回目 0.9（ピックアップ外れ = featuredRate 0.5 以上）
    const seq = [0, 0.9]; let i = 0;
    const r1 = pull({ misses: 0, guaranteedFeatured: false }, cfg, () => seq[i++]!, 0.5);
    expect(r1).toMatchObject({ won: true, featured: false, state: { guaranteedFeatured: true } });
    const r2 = pull(r1.state, cfg, () => 0, 0.5);
    expect(r2).toMatchObject({ won: true, featured: true, state: { guaranteedFeatured: false } });
    const seq2 = [0, 0.9]; let j = 0; // 確定枠は 2 回目の乱数を使わず必ずピックアップ
    expect(pull({ misses: 0, guaranteedFeatured: true }, cfg, () => seq2[j++]!, 0.5).featured).toBe(true);
  });
  it('期待回数と累積確率: 単調増加し、最後は 1。天井なしの単純な幾何分布より早い', () => {
    const e = expectation(cfg);
    expect(e.cumulative.at(-1)).toBe(1);
    expect(e.cumulative.every((x, i, a) => i === 0 || x >= a[i - 1]!)).toBe(true);
    expect(e.expectedPulls).toBeLessThan(1 / 0.006);
    expect(e.expectedPulls).toBeGreaterThan(50);
    expect(expectation({ baseRate: 0.5, hardPity: 1 }).expectedPulls).toBe(1);
    expect(expectation({ baseRate: 0.5, hardPity: 100 }).expectedPulls).toBeCloseTo(2, 5);
  });
  it('シミュレーションの平均が期待回数に近い', () => {
    const rand = seededRandom(2026);
    let total = 0;
    const trials = 4000;
    for (let t = 0; t < trials; t++) {
      let s: PityState = { misses: 0, guaranteedFeatured: false }, n = 0, won = false;
      while (!won) { const r = pull(s, cfg, rand); s = r.state; won = r.won; n++; }
      total += n;
    }
    expect(Math.abs(total / trials - expectation(cfg).expectedPulls)).toBeLessThan(2);
  });
  it('不正な設定は例外', () => {
    expect(() => rateAt(0, { baseRate: 0, hardPity: 10 })).toThrow(PityError);
    expect(() => rateAt(0, { baseRate: 0.1, hardPity: 0 })).toThrow(PityError);
    expect(() => rateAt(0, { baseRate: 0.1, hardPity: 10, softStart: 11 })).toThrow(PityError);
  });
});
