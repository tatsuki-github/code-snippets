import { describe, expect, it } from 'vitest';
import { pairwise, PairwiseError, uncoveredPairs, type Constraint } from './pairwise';

const params = {
  browser: ['Chrome', 'Safari', 'Edge', 'Firefox'],
  os: ['Windows', 'macOS', 'iOS', 'Android'],
  member: ['guest', 'basic', 'premium'],
  payment: ['card', 'cvs', 'later'],
  coupon: [true, false],
} as const;
type P = typeof params;
const constraint: Constraint<P> = (c) =>
  !(c.browser === 'Safari' && c.os !== undefined && !['macOS', 'iOS'].includes(c.os)) &&
  !(c.browser === 'Edge' && (c.os === 'iOS' || c.os === 'Android')) &&
  !(c.payment === 'later' && c.member === 'guest');

describe('pairwise', () => {
  it('制約なし: すべての 2 因子の組を網羅し、全組み合わせよりずっと少ない', () => {
    const r = pairwise(params);
    expect(uncoveredPairs(params, r.cases)).toEqual([]);
    expect(r.exhaustive).toBe(288);
    expect(r.cases.length).toBeGreaterThanOrEqual(16); // 4 × 4 が下限
    expect(r.cases.length).toBeLessThanOrEqual(22);
    expect(r.infeasible).toEqual([]);
  });
  it('3 因子 × 2 値は 4 ケースで足りる（最小）', () => {
    const r = pairwise({ a: [0, 1], b: [0, 1], c: [0, 1] });
    expect(r.cases.length).toBe(4);
    expect(r.totalPairs).toBe(12);
  });
  it('制約を守り、作れない組を報告する', () => {
    const r = pairwise(params, { constraint });
    for (const c of r.cases) expect(constraint(c)).toBe(true);
    expect(uncoveredPairs(params, r.cases, constraint)).toEqual([]);
    const bad = r.infeasible.map((x) => `${x.a[1]}+${x.b[1]}`).sort();
    expect(bad).toEqual(['Edge+Android', 'Edge+iOS', 'Safari+Android', 'Safari+Windows', 'guest+later'].sort());
  });
  it('2 因子では許されても、残りをどう選んでも満たせない組は infeasible になる', () => {
    // x=1 のときは z が必ず 1、y=1 のときは z が必ず 0 → x=1 と y=1 は同時に出せない
    const r = pairwise(
      { x: [0, 1], y: [0, 1], z: [0, 1] },
      {
        constraint: (c) => !(c.x === 1 && c.z === 0) && !(c.y === 1 && c.z === 1),
      },
    );
    // x=1+z=0 と y=1+z=1 は制約が直接禁じる組。x=1+y=1 は 3 因子目を埋める段階で作れないと分かる組
    expect(r.infeasible).toEqual([
      { a: ['x', 1], b: ['z', 0] },
      { a: ['y', 1], b: ['z', 1] },
      { a: ['x', 1], b: ['y', 1] },
    ]);
    expect(r.cases.some((c) => c.x === 1 && c.y === 1)).toBe(false);
  });
  it('同じ seed なら同じケース。seeds は先頭に入る', () => {
    const a = pairwise(params, { seed: 5, constraint });
    const b = pairwise(params, { seed: 5, constraint });
    expect(a.cases).toEqual(b.cases);
    const seed = {
      browser: 'Firefox',
      os: 'Android',
      member: 'premium',
      payment: 'later',
      coupon: false,
    } as const;
    const s = pairwise(params, { seeds: [seed], constraint });
    expect(s.cases[0]).toEqual(seed);
    const partial = pairwise(params, {
      seeds: [{ browser: 'Safari' }],
      constraint,
    });
    expect(partial.cases[0]!.browser).toBe('Safari');
    expect(['macOS', 'iOS']).toContain(partial.cases[0]!.os);
  });
  it('不正な指定', () => {
    expect(() => pairwise({ a: [1] })).toThrow(PairwiseError);
    expect(() => pairwise({ a: [1], b: [] })).toThrow(/値が無い/);
    expect(() => pairwise(params, { seeds: [{ browser: 'IE' as never }] })).toThrow(/値の一覧に無い/);
    expect(() =>
      pairwise(params, {
        constraint,
        seeds: [{ browser: 'Safari', os: 'Windows' }],
      }),
    ).toThrow(/制約を満たせない/);
  });
  it('uncoveredPairs は抜けている組を返す', () => {
    const p = { a: [1, 2], b: ['x', 'y'] };
    expect(
      uncoveredPairs(p, [
        { a: 1, b: 'x' },
        { a: 2, b: 'y' },
      ]),
    ).toEqual([
      { a: ['a', 1], b: ['b', 'y'] },
      { a: ['a', 2], b: ['b', 'x'] },
    ]);
  });
});
