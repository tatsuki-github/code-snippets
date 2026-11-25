import { describe, expect, it } from 'vitest';
import { array, assertProperty, bool, check, constant, int, nat, oneOf, PropertyError, record, seededRng, string, tuple, union } from './propertyCheck';

describe('propertyCheck', () => {
  it('同じ seed なら同じ乱数列・同じ入力', () => {
    const a = seededRng(7),
      b = seededRng(7);
    expect(Array.from({ length: 5 }, a)).toEqual(Array.from({ length: 5 }, b));
    const seen: number[][] = [];
    check(array(int()), (xs) => void seen.push(xs), { seed: 1, runs: 5 });
    const again: number[][] = [];
    check(array(int()), (xs) => void again.push(xs), { seed: 1, runs: 5 });
    expect(again).toEqual(seen);
  });
  it('成り立つ性質は ok', () => {
    const r = check(tuple(int(), int()), ([a, b]) => a + b === b + a, {
      seed: 3,
    });
    expect(r).toEqual({ ok: true, runs: 200, seed: 3 });
  });
  it('整数は境界の最小の反例まで縮める', () => {
    const r = check(int(-10_000, 10_000), (n) => n < 137, {
      seed: 5,
      runs: 500,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.counterexample).toBe(137);
    // 0 を含まない範囲は 0 に近い端へ
    const r2 = check(int(50, 100), () => false, { seed: 1 });
    if (!r2.ok) expect(r2.counterexample).toBe(50);
    const r3 = check(int(-100, -50), () => false, { seed: 1 });
    if (!r3.ok) expect(r3.counterexample).toBe(-50);
  });
  it('配列は要素を削り、要素も縮める', () => {
    const r = check(array(int(0, 100)), (xs) => !xs.some((x) => x >= 10), {
      seed: 11,
      runs: 300,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.counterexample).toEqual([10]);
    const dedupe = (xs: number[]) => xs.filter((x, i) => xs[i + 1] !== x);
    const r2 = check(array(int(0, 9)), (xs) => new Set(dedupe(xs)).size === dedupe(xs).length, { seed: 42, runs: 500 });
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.counterexample.length).toBe(3); // [a, b, a] の形が最小
      expect(r2.counterexample[0]).toBe(r2.counterexample[2]);
    }
  });
  it('minLength を下回る形には縮めない', () => {
    const r = check(array(nat(), { minLength: 2 }), () => false, { seed: 2 });
    if (!r.ok) expect(r.counterexample).toEqual([0, 0]);
  });
  it('map / filter / record / string を通しても縮められる', () => {
    // map で作った偶数は元の整数ごと縮めるので最小まで届く
    const even = int(0, 500).map((n) => n * 2);
    const r = check(even, (n) => n < 100, { seed: 9, runs: 300 });
    if (!r.ok) expect(r.counterexample).toBe(100);
    else throw new Error('失敗するはず');
    // filter は条件を満たさない候補を飛ばすため、最小の手前で止まることがある（偶数・100 以上・元より小さいことだけ保証）
    const f = check(
      int(0, 1000).filter((n) => n % 2 === 0),
      (n) => n < 100,
      { seed: 9, runs: 300 },
    );
    if (!f.ok) {
      expect(f.counterexample % 2).toBe(0);
      expect(f.counterexample).toBeGreaterThanOrEqual(100);
      expect(f.counterexample).toBeLessThanOrEqual(f.original);
    } else throw new Error('失敗するはず');
    const rec = check(record({ a: int(0, 50), s: string({ chars: 'ab', maxLength: 8 }) }), (v) => !(v.a > 3 && v.s.includes('b')), { seed: 4, runs: 500 });
    if (!rec.ok) expect(rec.counterexample).toEqual({ a: 4, s: 'b' });
    else throw new Error('失敗するはず');
  });
  it('例外も失敗として扱い、縮めた後の例外を返す', () => {
    const r = check(
      int(0, 1000),
      (n) => {
        if (n > 7) throw new Error(`too big ${n}`);
      },
      { seed: 8 },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.counterexample).toBe(8);
      expect((r.error as Error).message).toBe('too big 8');
    }
  });
  it('assertProperty は反例と seed をメッセージに載せる', () => {
    expect(() =>
      assertProperty(string({ chars: 'xy' }), (s) => !s.includes('y'), {
        seed: 6,
      }),
    ).toThrow(/反例: "y"[\s\S]*seed=6|seed=6[\s\S]*反例: "y"/);
    expect(() => assertProperty(bool(), () => true)).not.toThrow();
  });
  it('size は小さい入力から大きくする', () => {
    const lens: number[] = [];
    check(array(constant(1)), (xs) => void lens.push(xs.length), {
      seed: 1,
      runs: 50,
      maxSize: 30,
    });
    expect(Math.max(...lens.slice(0, 5))).toBeLessThanOrEqual(5);
    expect(Math.max(...lens)).toBeGreaterThan(10);
  });
  it('oneOf / union / 不正な指定', () => {
    const r = check(oneOf('a', 'b', 'c'), (v) => v !== 'c', { seed: 1 });
    if (!r.ok) expect(r.counterexample).toBe('c');
    const u = check(union(constant(0), int(100, 200)), (n) => n < 150, {
      seed: 3,
      runs: 300,
    });
    if (!u.ok) expect(u.counterexample).toBe(150);
    expect(() => int(5, 1)).toThrow(PropertyError);
    expect(() => oneOf()).toThrow(PropertyError);
    expect(() =>
      check(
        int().filter(() => false),
        () => true,
      ),
    ).toThrow(/filter/);
  });
});
