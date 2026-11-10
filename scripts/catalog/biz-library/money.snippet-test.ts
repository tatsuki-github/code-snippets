
import { describe, expect, it } from 'vitest';
import { add, allocate, divideRound, formatMoney, money, multiply, parseMoney, subtract, parseJpAmount } from './money';

describe('money', () => {
  it('整数の最小単位で計算し、浮動小数の誤差が出ない', () => {
    expect(parseMoney('19.99', 'USD').amount).toBe(1999);
    expect(parseMoney('0.1', 'USD').amount + parseMoney('0.2', 'USD').amount).toBe(30);
    expect(parseMoney('1,234,567', 'JPY').amount).toBe(1234567);
    expect(parseMoney('-5.50', 'USD').amount).toBe(-550);
    expect(() => parseMoney('1.5', 'JPY')).toThrow(/decimal places/);
    expect(() => parseMoney('1,23', 'JPY')).toThrow();
    expect(() => parseMoney('abc', 'JPY')).toThrow();
    expect(() => money(1.5, 'JPY')).toThrow();
    expect(() => money(1, 'XXX')).toThrow(/unsupported/);
  });
  it('通貨が違う加減算は拒否する', () => {
    expect(add(money(100, 'JPY'), money(50, 'JPY')).amount).toBe(150);
    expect(subtract(money(100, 'JPY'), money(150, 'JPY')).amount).toBe(-50);
    expect(() => add(money(1, 'JPY'), money(1, 'USD'))).toThrow(/mismatch/);
  });
  it('divideRound: 各丸めモードと負数', () => {
    expect(divideRound(5, 2, 'round')).toBe(3);
    expect(divideRound(-5, 2, 'round')).toBe(-3);
    expect(divideRound(7, 3, 'floor')).toBe(2);
    expect(divideRound(-7, 3, 'floor')).toBe(-3);
    expect(divideRound(7, 3, 'ceil')).toBe(3);
    expect(divideRound(-7, 3, 'ceil')).toBe(-2);
    expect(divideRound(-7, 3, 'trunc')).toBe(-2);
    expect(divideRound(6, 3, 'floor')).toBe(2);
    expect(divideRound(1, -2, 'round')).toBe(-1);
    expect(() => divideRound(1, 0)).toThrow();
    expect(multiply(money(1980, 'JPY'), 3).amount).toBe(5940);
  });
  it('allocate: 合計が必ず一致し、比率に比例する', () => {
    expect(allocate(money(10000, 'JPY'), [1, 1, 1]).map((m) => m.amount)).toEqual([3334, 3333, 3333]);
    expect(allocate(money(100, 'JPY'), [70, 30]).map((m) => m.amount)).toEqual([70, 30]);
    expect(allocate(money(-10, 'JPY'), [1, 1, 1]).map((m) => m.amount)).toEqual([-4, -3, -3]);
    expect(allocate(money(5, 'JPY'), [0, 1]).map((m) => m.amount)).toEqual([0, 5]);
    for (let total = 0; total < 200; total += 7) for (const r of [[1, 2, 3], [5, 5], [1, 1, 1, 1, 1, 1, 1], [97, 3]]) expect(allocate(money(total, 'JPY'), r).reduce((a, m) => a + m.amount, 0)).toBe(total);
    expect(() => allocate(money(1, 'JPY'), [0, 0])).toThrow();
    expect(() => allocate(money(1, 'JPY'), [])).toThrow();
  });
  it('formatMoney', () => {
    expect(formatMoney(money(1234567, 'JPY'), 'en-US')).toBe('¥1,234,567');
    expect(formatMoney(money(1999, 'USD'), 'en-US')).toBe('$19.99');
  });
});

describe('parseJpAmount（帳票・Excel の円表記）', () => {
  it.each([['1,000円', 1000], ['¥1,000', 1000], ['￥１，０００', 1000], ['△500', -500], ['▲1,500円', -1500], ['(2,000)', -2000], ['-30', -30], ['0', 0], [' 12 ', 12], ['１２３４５６７８', 12345678]])('%s → %s', (t, n) => { expect(parseJpAmount(t)).toBe(n); });
  it.each(['', '1.5', '1億円', '3万円', '12,34', '1,000.00', 'abc', '1,0000', '--5', '△', '()', '99999999999999999999', '1 000 円x'])('%j は例外（黙って 0 や概算にしない）', (t) => { expect(() => parseJpAmount(t)).toThrow(RangeError); });
});
