import { describe, expect, it } from 'vitest';
import { BillingTermsError, billingPeriod, closingDateFor, paymentDueDate, parseTermsText, scheduleFor } from './billingTerms';

describe('billingTerms', () => {
  it('20日締め: 当日は同月、翌日は翌月の締めに入る', () => {
    expect(closingDateFor('2026-03-20', 20)).toBe('2026-03-20');
    expect(closingDateFor('2026-03-21', 20)).toBe('2026-04-20');
    expect(closingDateFor('2026-12-25', 20)).toBe('2027-01-20');
  });
  it('月末締め・31日締めは 2 月の月末（うるう年含む）に丸まる', () => {
    expect(closingDateFor('2026-02-10', 'end')).toBe('2026-02-28');
    expect(closingDateFor('2028-02-29', 31)).toBe('2028-02-29');
    expect(closingDateFor('2026-01-31', 'end')).toBe('2026-01-31');
  });
  it('請求期間は前回締めの翌日から。月末締めは 1 日〜月末', () => {
    expect(billingPeriod('2026-04-20', 20)).toEqual({ from: '2026-03-21', to: '2026-04-20' });
    expect(billingPeriod('2026-03-31', 'end')).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    expect(billingPeriod('2026-01-31', 'end')).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(billingPeriod('2026-03-28', 28)).toEqual({ from: '2026-03-01', to: '2026-03-28' });
  });
  it('支払日: 月末払いは月の長さに合わせ、30日払いの 2 月は月末', () => {
    expect(paymentDueDate('2026-01-31', { monthsLater: 1, payDay: 'end' })).toBe('2026-02-28');
    expect(paymentDueDate('2026-01-31', { monthsLater: 1, payDay: 30 })).toBe('2026-02-28');
    expect(paymentDueDate('2026-11-30', { monthsLater: 2, payDay: 10 })).toBe('2027-01-10');
  });
  it('休日補正: 2026-02-28 は土曜。翌営業日は 3/2、前営業日は 2/27', () => {
    const t = { monthsLater: 1, payDay: 'end' as const };
    expect(paymentDueDate('2026-01-31', { ...t, holiday: 'next' })).toBe('2026-03-02');
    expect(paymentDueDate('2026-01-31', { ...t, holiday: 'prev' })).toBe('2026-02-27');
    expect(paymentDueDate('2026-01-31', t)).toBe('2026-02-28');
  });
  it('祝日・休業日も飛ばす（5/4・5/5 が休業日なら、5/4 払いは 5/6）', () => {
    const hol = new Set(['2026-05-04', '2026-05-05']);
    expect(paymentDueDate('2026-04-30', { monthsLater: 1, payDay: 4, holiday: 'next' }, (d) => hol.has(d))).toBe('2026-05-06');
  });
  it('scheduleFor: 取引日から一式を出す', () => {
    expect(scheduleFor('2026-03-25', { closeDay: 20, monthsLater: 1, payDay: 'end' })).toEqual({
      closing: '2026-04-20', from: '2026-03-21', to: '2026-04-20', due: '2026-05-31',
    });
  });
  it('表記の解釈', () => {
    expect(parseTermsText('月末締め翌月末払い')).toEqual({ closeDay: 'end', monthsLater: 1, payDay: 'end' });
    expect(parseTermsText('２０日締め 翌々月１０日払い')).toEqual({ closeDay: 20, monthsLater: 2, payDay: 10 });
    expect(parseTermsText('末日締め翌月末払い').closeDay).toBe('end');
    expect(() => parseTermsText('随時')).toThrow(BillingTermsError);
    expect(() => parseTermsText('40日締め翌月末払い')).toThrow(BillingTermsError);
  });
  it('存在しない日付・不正な値は例外', () => {
    expect(() => closingDateFor('2026-02-30', 'end')).toThrow(BillingTermsError);
    expect(() => closingDateFor('2026-13-01', 20)).toThrow(BillingTermsError);
    expect(() => closingDateFor('2026/03/01', 20)).toThrow(BillingTermsError);
    expect(() => closingDateFor('2026-03-01', 0)).toThrow(BillingTermsError);
    expect(() => paymentDueDate('2026-03-31', { monthsLater: -1, payDay: 'end' })).toThrow(BillingTermsError);
  });
});
