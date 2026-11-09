import { describe, expect, it } from 'vitest';
import { ageOn, classAge, fiscalYearOf, fiscalYearRange, legalAgeOn, nurseryClassLabel, schoolGrade } from '../scripts/catalog/biz-library/schoolYear';

describe('schoolYear', () => {
  it('年度: 4 月始まり(既定)と任意の開始月', () => {
    expect(fiscalYearOf('2027-03-31')).toBe(2026);
    expect(fiscalYearOf('2027-04-01')).toBe(2027);
    expect(fiscalYearOf('2027-08-31', 9)).toBe(2026);
    expect(fiscalYearRange(2026)).toEqual({ from: '2026-04-01', to: '2027-03-31' });
    expect(fiscalYearRange(2027, 1)).toEqual({ from: '2027-01-01', to: '2027-12-31' });
    expect(() => fiscalYearOf('2027-02-29')).toThrow(RangeError);
    expect(() => fiscalYearOf('2027-04-01', 13)).toThrow(RangeError);
  });
  it('普段の満年齢と法律上の年齢(前日に増える)。2/29 生まれ', () => {
    expect(ageOn('2020-11-10', '2026-11-09')).toBe(5);
    expect(ageOn('2020-11-10', '2026-11-10')).toBe(6);
    expect(legalAgeOn('2020-11-10', '2026-11-09')).toBe(6);
    expect(legalAgeOn('2020-11-10', '2026-11-08')).toBe(5);
    expect(ageOn('2020-02-29', '2025-02-28')).toBe(4);
    expect(ageOn('2020-02-29', '2025-03-01')).toBe(5);
    expect(legalAgeOn('2020-02-29', '2025-02-28')).toBe(5);
    expect(legalAgeOn('2020-03-01', '2025-02-28')).toBe(5); // 3/1 生まれの前日は平年 2/28
    expect(legalAgeOn('2026-11-09', '2026-11-09')).toBe(0);
    expect(() => ageOn('2026-11-10', '2026-11-09')).toThrow(RangeError);
  });
  it('クラス年齢: 4/2〜翌 4/1 生まれが同じクラス(4/1 生まれは早生まれ)', () => {
    expect(classAge('2021-04-02', 2026)).toBe(4);
    expect(classAge('2022-04-01', 2026)).toBe(4);
    expect(classAge('2022-04-02', 2026)).toBe(3);
    expect(classAge('2025-11-01', 2026)).toBe(0);
    expect(classAge('2026-04-01', 2026)).toBe(0);
    expect(classAge('2026-05-01', 2026)).toBe(-1); // 年度の途中で生まれた
    expect(nurseryClassLabel(5)).toBe('5歳児');
    expect(nurseryClassLabel(6)).toBeNull();
    expect(nurseryClassLabel(-1)).toBeNull();
  });
  it('学年: 2026 年度の小学 1 年は 2019-04-02〜2020-04-01 生まれ。中学・高校、範囲外は null', () => {
    expect(schoolGrade('2019-04-02', 2026)).toEqual({ stage: '小学', grade: 1, label: '小学1年' });
    expect(schoolGrade('2020-04-01', 2026)?.label).toBe('小学1年');
    expect(schoolGrade('2019-04-01', 2026)?.label).toBe('小学2年');
    expect(schoolGrade('2020-04-02', 2026)).toBeNull();
    expect(classAge('2020-04-02', 2026)).toBe(5); // 年長
    expect(classAge('2021-04-01', 2026)).toBe(5);
    expect(schoolGrade('2013-04-02', 2026)?.label).toBe('中学1年');
    expect(schoolGrade('2008-04-02', 2026)?.label).toBe('高校3年');
    expect(schoolGrade('2008-04-01', 2026)).toBeNull();
  });
});
