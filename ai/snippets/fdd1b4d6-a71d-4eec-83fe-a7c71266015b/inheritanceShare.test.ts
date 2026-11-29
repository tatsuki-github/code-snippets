import { describe, expect, it } from 'vitest';
import { InheritanceError, amountOf, legalShares, type Share } from './inheritanceShare';

const frac = (shares: Share[]) => Object.fromEntries(shares.map((s) => [s.id, `${s.numerator}/${s.denominator}`]));
const sumOf = (shares: Share[]) => shares.reduce((s, x) => s + x.numerator / x.denominator, 0);

describe('inheritanceShare', () => {
  it('第 1 順位: 配偶者と子は 2 分の 1 ずつ、子は人数で等分', () => {
    expect(frac(legalShares({ spouse: { id: 'S' }, children: [{ id: 'A', alive: true }, { id: 'B', alive: true }] }))).toEqual({ S: '1/2', A: '1/4', B: '1/4' });
  });
  it('配偶者がいなければ、子が全部を等分する。配偶者だけなら全部', () => {
    expect(frac(legalShares({ children: [{ id: 'A', alive: true }, { id: 'B', alive: true }, { id: 'C', alive: true }] }))).toEqual({ A: '1/3', B: '1/3', C: '1/3' });
    expect(frac(legalShares({ spouse: { id: 'S' } }))).toEqual({ S: '1/1' });
  });
  it('代襲相続: 亡くなった子の取り分を、その子（孫）が等分する。再代襲も同様', () => {
    const s = legalShares({ spouse: { id: 'S' }, children: [{ id: 'A', alive: true }, { id: 'B', alive: true }, { id: 'C', alive: false, descendants: [{ id: 'g1', alive: true }, { id: 'g2', alive: true }] }] });
    expect(frac(s)).toEqual({ S: '1/2', A: '1/6', B: '1/6', g1: '1/12', g2: '1/12' });
    expect(s.find((x) => x.id === 'g1')!.role).toBe('descendant');
    const deep = legalShares({ children: [{ id: 'A', alive: false, descendants: [{ id: 'g', alive: false, descendants: [{ id: 'gg', alive: true }] }] }] });
    expect(frac(deep)).toEqual({ gg: '1/1' });
  });
  it('子が亡くなっていて、その子もいなければ、その系統は無い（他の子の取り分が増える）', () => {
    expect(frac(legalShares({ children: [{ id: 'A', alive: true }, { id: 'B', alive: false }] }))).toEqual({ A: '1/1' });
  });
  it('相続放棄した子は初めからいなかったものとして扱い、代襲もしない', () => {
    const s = legalShares({ spouse: { id: 'S' }, children: [{ id: 'A', alive: true }, { id: 'B', alive: true, renounced: true, descendants: [{ id: 'x', alive: true }] }] });
    expect(frac(s)).toEqual({ S: '1/2', A: '1/2' });
  });
  it('第 2 順位: 子がいなければ、配偶者 3 分の 2 と直系尊属 3 分の 1（親等の近い生存者で等分）', () => {
    const asc = [{ id: 'F', alive: true, degree: 1 }, { id: 'M', alive: true, degree: 1 }, { id: 'GF', alive: true, degree: 2 }];
    expect(frac(legalShares({ spouse: { id: 'S' }, ascendants: asc }))).toEqual({ S: '2/3', F: '1/6', M: '1/6' });
    expect(frac(legalShares({ ascendants: [{ id: 'F', alive: false, degree: 1 }, { id: 'GF', alive: true, degree: 2 }, { id: 'GM', alive: true, degree: 2 }] }))).toEqual({ GF: '1/2', GM: '1/2' });
  });
  it('第 3 順位: 子も直系尊属もいなければ、配偶者 4 分の 3 と兄弟姉妹 4 分の 1（半血は全血の 2 分の 1）', () => {
    const sib = [{ id: 'B1', alive: true }, { id: 'B2', alive: true }, { id: 'H', alive: true, halfBlood: true }];
    expect(frac(legalShares({ spouse: { id: 'S' }, siblings: sib }))).toEqual({ S: '3/4', B1: '1/10', B2: '1/10', H: '1/20' });
  });
  it('兄弟姉妹が亡くなっていれば、その子（甥・姪）が代襲する（一代限り）', () => {
    const s = legalShares({ siblings: [{ id: 'B1', alive: true }, { id: 'B2', alive: false, children: [{ id: 'n1', alive: true }, { id: 'n2', alive: true }] }] });
    expect(frac(s)).toEqual({ B1: '1/2', n1: '1/4', n2: '1/4' });
    expect(s.find((x) => x.id === 'n1')!.role).toBe('nephew');
  });
  it('上の順位に相続人がいれば、下の順位は相続しない。相続人が誰もいなければ空', () => {
    const s = legalShares({ children: [{ id: 'A', alive: true }], ascendants: [{ id: 'F', alive: true, degree: 1 }], siblings: [{ id: 'B', alive: true }] });
    expect(frac(s)).toEqual({ A: '1/1' });
    expect(legalShares({})).toEqual([]);
    expect(legalShares({ spouse: { id: 'S', renounced: true } })).toEqual([]);
  });
  it('どの組み合わせでも、割合の合計は 1', () => {
    const cases = [
      { spouse: { id: 'S' }, children: [{ id: 'A', alive: true }, { id: 'B', alive: false, descendants: [{ id: 'g', alive: true }] }] },
      { spouse: { id: 'S' }, ascendants: [{ id: 'F', alive: true, degree: 1 }] },
      { spouse: { id: 'S' }, siblings: [{ id: 'X', alive: true }, { id: 'Y', alive: true, halfBlood: true }, { id: 'Z', alive: false, children: [{ id: 'n', alive: true }] }] },
    ];
    for (const c of cases) expect(sumOf(legalShares(c as never))).toBeCloseTo(1, 12);
  });
  it('遺産額に掛けた金額（1 円未満切り捨て）。不正な遺産額・重複した識別子・親等は拒否する', () => {
    const [s] = legalShares({ spouse: { id: 'S' }, children: [{ id: 'A', alive: true }, { id: 'B', alive: true }, { id: 'C', alive: true }] });
    expect(amountOf(s!, 100_000_001)).toBe(50_000_000);
    expect(amountOf({ numerator: 1, denominator: 3 }, 100)).toBe(33);
    expect(() => amountOf({ numerator: 1, denominator: 2 }, -1)).toThrow(InheritanceError);
    expect(() => legalShares({ spouse: { id: 'A' }, children: [{ id: 'A', alive: true }] })).toThrow('重複');
    expect(() => legalShares({ children: [{ id: '', alive: true }] })).toThrow(InheritanceError);
    expect(() => legalShares({ ascendants: [{ id: 'F', alive: true, degree: 0 }] })).toThrow('親等');
  });
});
