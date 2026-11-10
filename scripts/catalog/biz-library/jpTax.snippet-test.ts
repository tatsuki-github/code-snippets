
import { describe, expect, it } from 'vitest';
import { summarizeInvoice, taxInInclusive, taxOnExclusive } from './jpTax';

describe('jpTax', () => {
  it('税抜/税込の端数処理', () => {
    expect(taxOnExclusive(1980, 10)).toBe(198);
    expect(taxOnExclusive(1999, 10, 'floor')).toBe(199);
    expect(taxOnExclusive(1999, 10, 'ceil')).toBe(200);
    expect(taxOnExclusive(1995, 10, 'round')).toBe(200);
    expect(taxOnExclusive(100, 8)).toBe(8);
    expect(taxInInclusive(1100, 10)).toBe(100);
    expect(taxInInclusive(108, 8)).toBe(8);
    expect(taxInInclusive(1000, 10, 'floor')).toBe(90);
  });
  it('インボイス: 税率ごとに 1 回だけ端数処理する（行ごとに丸めた合計とは異なる）', () => {
    const s = summarizeInvoice([{ amount: 1980, rate: 10 }, { amount: 3333, rate: 10 }, { amount: 1200, rate: 8 }]);
    expect(s.byRate).toEqual([{ rate: 10, subtotal: 5313, tax: 531, total: 5844 }, { rate: 8, subtotal: 1200, tax: 96, total: 1296 }]);
    expect(s).toMatchObject({ subtotal: 6513, tax: 627, total: 7140 });
    const perLine = [1999, 1999, 1999].map((a) => taxOnExclusive(a, 10)).reduce((a, b) => a + b, 0);
    expect(perLine).toBe(597);
    expect(summarizeInvoice([1999, 1999, 1999].map((amount) => ({ amount, rate: 10 as const }))).tax).toBe(599);
  });
  it('税込入力・値引き(負数)・非課税・不正入力', () => {
    expect(summarizeInvoice([{ amount: 1100, rate: 10 }], { priceMode: 'inclusive' }).byRate[0]).toEqual({ rate: 10, subtotal: 1000, tax: 100, total: 1100 });
    expect(summarizeInvoice([{ amount: 1000, rate: 10 }, { amount: -300, rate: 10 }]).tax).toBe(70);
    expect(summarizeInvoice([{ amount: 500, rate: 0 }]).total).toBe(500);
    expect(summarizeInvoice([]).total).toBe(0);
    expect(() => summarizeInvoice([{ amount: 1.5, rate: 10 }])).toThrow();
    expect(() => summarizeInvoice([{ amount: 1, rate: 5.5 }])).toThrow();
  });
});
