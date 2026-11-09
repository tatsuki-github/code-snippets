import { describe, expect, it } from 'vitest';
import { nextGrade, premium, refundOnCancel, shortRate } from '../scripts/catalog/biz-library/insuranceRating';

describe('shortRate', () => {
  const s = '2026-04-01';
  it('日数の区分: 7 日まで・15 日まで。当日の解約も最短の区分', () => {
    expect(shortRate(s, '2026-04-01')).toBe(0.10);
    expect(shortRate(s, '2026-04-08')).toBe(0.10); // 7 日
    expect(shortRate(s, '2026-04-09')).toBe(0.15); // 8 日 → 15 日までの区分
    expect(shortRate(s, '2026-04-16')).toBe(0.15); // 15 日
    expect(shortRate(s, '2026-04-17')).toBe(0.25); // 16 日 → 1 か月以内
  });
  it('月数の区分: 応当日までは同じ月数、1 日でも超えたら次の月数に切り上げ', () => {
    expect(shortRate(s, '2026-05-01')).toBe(0.25); // ちょうど 1 か月
    expect(shortRate(s, '2026-05-02')).toBe(0.35);
    expect(shortRate(s, '2026-07-01')).toBe(0.45);
    expect(shortRate(s, '2026-07-02')).toBe(0.55);
    expect(shortRate(s, '2026-10-01')).toBe(0.70);
    expect(shortRate(s, '2027-03-01')).toBe(0.95);
    expect(shortRate(s, '2027-04-01')).toBe(1);
  });
  it('月末の契約日: 応当日が無い月は月末で数える', () => {
    expect(shortRate('2026-01-31', '2026-02-28')).toBe(0.25);
    expect(shortRate('2026-01-31', '2026-03-01')).toBe(0.35);
  });
  it('表は差し替えられる。開始前の解約は例外', () => {
    expect(shortRate(s, '2026-05-01', [{ upToMonths: 12, rate: 0.5 }])).toBe(0.5);
    expect(shortRate(s, '2030-01-01', [{ upToMonths: 12, rate: 0.5 }])).toBe(1);
    expect(() => shortRate(s, '2026-03-31')).toThrow(RangeError);
    expect(() => shortRate(s, '2026-02-30')).toThrow(RangeError);
  });
});

describe('refundOnCancel', () => {
  it('保険会社が受け取る分は切り上げ、返戻は残り', () => {
    expect(refundOnCancel(60000, '2026-04-01', '2027-03-31', '2026-07-02')).toEqual({ refund: 27000, retained: 33000, rate: 0.55 });
    expect(refundOnCancel(33333, '2026-04-01', '2027-03-31', '2026-05-01')).toEqual({ refund: 24999, retained: 8334, rate: 0.25 });
    expect(refundOnCancel(60000, '2026-04-01', '2027-03-31', '2026-04-01')).toMatchObject({ refund: 54000, rate: 0.10 });
  });
  it('満期日の翌日(満了)は返戻 0。期間外・不正な金額は例外', () => {
    expect(refundOnCancel(60000, '2026-04-01', '2027-03-31', '2027-04-01').refund).toBe(0);
    expect(() => refundOnCancel(60000, '2026-04-01', '2027-03-31', '2027-04-02')).toThrow(RangeError);
    expect(() => refundOnCancel(-1, '2026-04-01', '2027-03-31', '2026-05-01')).toThrow(RangeError);
    expect(() => refundOnCancel(1000, '2027-04-01', '2026-03-31', '2026-05-01')).toThrow(RangeError);
  });
});

describe('nextGrade', () => {
  it('無事故は +1(上限 20)、3 等級ダウンは −3、1 等級ダウンは −1、ノーカウントのみは据え置き', () => {
    expect(nextGrade(10)).toBe(11);
    expect(nextGrade(20)).toBe(20);
    expect(nextGrade(10, { threeDown: 1 })).toBe(7);
    expect(nextGrade(10, { threeDown: 2, oneDown: 1 })).toBe(3);
    expect(nextGrade(10, { oneDown: 1 })).toBe(9);
    expect(nextGrade(10, { noCount: 2 })).toBe(10);
    expect(nextGrade(2, { threeDown: 1 })).toBe(1);
    expect(nextGrade(10, { noCount: 1, threeDown: 1 })).toBe(7);
  });
  it('異常系', () => {
    expect(() => nextGrade(0)).toThrow(RangeError);
    expect(() => nextGrade(21)).toThrow(RangeError);
    expect(() => nextGrade(5, { threeDown: -1 })).toThrow(RangeError);
    expect(() => nextGrade(5, { oneDown: 1.5 })).toThrow(RangeError);
  });
});

describe('premium', () => {
  it('係数を掛けてから 1 回だけ端数処理(途中で丸めると 1 円ずれる)', () => {
    expect(premium(80000, [0.62, 1.1, 0.95])).toBe(51832); // 51832.0
    expect(premium(33333, [0.77, 0.9])).toBe(23099); // 23099.769 を切り捨て
    expect(premium(33333, [0.77, 0.9], 'round')).toBe(23100);
    expect(premium(33333, [0.77, 0.9], 'ceil')).toBe(23100);
    expect(premium(1000, [])).toBe(1000);
    expect(premium(1000, [0.1, 0.1, 0.1])).toBe(1); // 浮動小数の誤差で 0 にならない
  });
  it('異常系', () => {
    expect(() => premium(-1, [1])).toThrow(RangeError);
    expect(() => premium(1000, [-0.1])).toThrow(RangeError);
    expect(() => premium(1000, [NaN])).toThrow(RangeError);
  });
});
