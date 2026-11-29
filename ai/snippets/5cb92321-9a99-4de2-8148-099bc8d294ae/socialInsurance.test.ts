import { describe, expect, it } from 'vitest';
import { SocialInsuranceError, findGrade, monthlyPremiums, splitPremium, standardBonus, validateGradeTable, type GradeRow } from './socialInsurance';

const table: GradeRow[] = [
  { grade: 1, standard: 58_000, from: 0, to: 63_000 },
  { grade: 2, standard: 68_000, from: 63_000, to: 73_000 },
  { grade: 3, standard: 300_000, from: 73_000, to: null },
];

describe('socialInsurance', () => {
  it('報酬月額から等級（標準報酬月額）を引く。境界は「以上・未満」', () => {
    expect(findGrade(table, 0).grade).toBe(1);
    expect(findGrade(table, 62_999).grade).toBe(1);
    expect(findGrade(table, 63_000)).toMatchObject({ grade: 2, standard: 68_000 });
    expect(findGrade(table, 73_000).grade).toBe(3);
    expect(findGrade(table, 9_999_999).standard).toBe(300_000);
  });
  it('等級表の不備（空・隙間・逆順・最上位に上限・途中の上限なし）と、不正な報酬月額は拒否する', () => {
    expect(() => validateGradeTable([])).toThrow('空');
    expect(() => validateGradeTable([table[0]!, { ...table[1]!, from: 64_000 }, table[2]!])).toThrow('連続していません');
    expect(() => validateGradeTable([table[1]!, table[0]!, table[2]!])).toThrow(SocialInsuranceError);
    expect(() => validateGradeTable([table[0]!, table[1]!, { ...table[2]!, to: 99 }])).toThrow('範囲が不正');
    expect(() => validateGradeTable([{ ...table[0]!, to: null }, table[1]!, table[2]!])).toThrow(SocialInsuranceError);
    expect(() => findGrade(table, -1)).toThrow(SocialInsuranceError);
    expect(() => findGrade(table, 1.5)).toThrow(SocialInsuranceError);
  });
  it('標準賞与額: 1,000 円未満切り捨て、上限を超えない', () => {
    expect(standardBonus(1_234_567, 5_730_000)).toBe(1_234_000);
    expect(standardBonus(999, 100)).toBe(0);
    expect(standardBonus(9_000_000, 5_730_000)).toBe(5_730_000);
    expect(() => standardBonus(-1, 1)).toThrow(SocialInsuranceError);
  });
  it('労使折半: 標準報酬 × 率。割り切れるときは同額', () => {
    expect(splitPremium(300_000, 9.98)).toEqual({ total: 29_940, employee: 14_970, employer: 14_970 });
    expect(splitPremium(300_000, 18.3)).toEqual({ total: 54_900, employee: 27_450, employer: 27_450 });
  });
  it('折半で 50 銭ちょうどは本人負担を切り捨て（事業主が 1 円多い）、50 銭を超えれば切り上げ', () => {
    expect(splitPremium(100_000, 9.991)).toEqual({ total: 9_991, employee: 4_995, employer: 4_996 }); // 4,995.5 円 → 4,995
    expect(splitPremium(59_013, 10)).toEqual({ total: 5_901, employee: 2_951, employer: 2_950 }); // 2,950.65 円 → 2,951
    expect(splitPremium(58_000, 9.98)).toEqual({ total: 5_788, employee: 2_894, employer: 2_894 }); // 2,894.2 円 → 2,894
  });
  it('率が 0・標準報酬が 0 なら保険料なし。本人と事業主の合計は常に総額に一致する', () => {
    expect(splitPremium(300_000, 0)).toEqual({ total: 0, employee: 0, employer: 0 });
    for (const [s, r] of [[98_000, 9.98], [59_013, 10], [104_000, 18.3], [1_390_000, 9.91]] as const) {
      const p = splitPremium(s, r);
      expect(p.employee + p.employer).toBe(p.total);
    }
  });
  it('率の形式違い（負・100 超・小数 4 桁）や不正な標準報酬は拒否する', () => {
    expect(() => splitPremium(300_000, -1)).toThrow(SocialInsuranceError);
    expect(() => splitPremium(300_000, 101)).toThrow(SocialInsuranceError);
    expect(() => splitPremium(300_000, 9.9812)).toThrow('小数 3 桁');
    expect(() => splitPremium(-1, 9.98)).toThrow(SocialInsuranceError);
    expect(() => splitPremium(1.5, 9.98)).toThrow(SocialInsuranceError);
  });
  const rates = { health: 9.98, care: 1.6, pension: 18.3 };
  it('月額保険料: 40 歳未満は健康保険と厚生年金のみ。40〜64 歳は介護保険が加わる', () => {
    const young = monthlyPremiums({ monthlyPay: 310_000, age: 30, healthTable: table, pensionTable: table, rates });
    expect(young).toMatchObject({ healthGrade: 3, healthStandard: 300_000, care: null });
    expect(young.employee).toBe(14_970 + 27_450);
    const mid = monthlyPremiums({ monthlyPay: 310_000, age: 45, healthTable: table, pensionTable: table, rates });
    expect(mid.care).toEqual({ total: 4_800, employee: 2_400, employer: 2_400 });
    expect(mid.employee).toBe(14_970 + 2_400 + 27_450);
    expect(mid.employer).toBe(mid.employee);
  });
  it('年齢の境界: 39 歳は介護なし、40 歳から介護あり、64 歳まで介護あり・65 歳から介護なし、70 歳から厚生年金なし', () => {
    const at = (age: number) => monthlyPremiums({ monthlyPay: 310_000, age, healthTable: table, pensionTable: table, rates });
    expect(at(39).care).toBeNull();
    expect(at(40).care).not.toBeNull();
    expect(at(64).care).not.toBeNull();
    expect(at(65).care).toBeNull();
    expect(at(69).pension).not.toBeNull();
    expect(at(70)).toMatchObject({ pension: null, pensionGrade: null, pensionStandard: null });
    expect(at(70).employee).toBe(14_970);
  });
  it('健康保険と厚生年金で別の等級表（上限・下限が違う）を使える', () => {
    const pensionCapped: GradeRow[] = [{ grade: 1, standard: 88_000, from: 0, to: 93_000 }, { grade: 2, standard: 650_000, from: 93_000, to: null }];
    const r = monthlyPremiums({ monthlyPay: 1_000_000, age: 30, healthTable: table, pensionTable: pensionCapped, rates });
    expect(r).toMatchObject({ healthStandard: 300_000, pensionStandard: 650_000 });
    expect(() => monthlyPremiums({ monthlyPay: 1, age: 200, healthTable: table, pensionTable: table, rates })).toThrow(SocialInsuranceError);
  });
});
