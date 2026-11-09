import { describe, expect, it } from 'vitest';
import { addMonthsClamped, contactPlan, nextRecall, recallStatus } from '../scripts/catalog/biz-library/recallSchedule';

const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const isOpen = (d: string) => dow(d) !== 0 && dow(d) !== 4; // 日曜・木曜休診

describe('nextRecall', () => {
  it('n か月後の同じ日。無ければ月末。年またぎ・閏年', () => {
    expect(addMonthsClamped('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonthsClamped('2027-08-31', 6)).toBe('2028-02-29');
    expect(addMonthsClamped('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2026-03-15', -4)).toBe('2025-11-15');
    expect(addMonthsClamped('2026-12-15', 1)).toBe('2027-01-15');
  });
  it('休診日なら次の診療日へ(previous なら前の診療日へ)。診療日が見つからなければ例外', () => {
    expect(nextRecall('2026-08-31', 6, isOpen)).toBe('2027-03-01'); // 2/28 は日曜
    expect(nextRecall('2026-08-31', 6, isOpen, { adjust: 'previous' })).toBe('2027-02-27'); // 土曜
    expect(nextRecall('2026-05-07', 6, isOpen)).toBe('2026-11-07'); // 土曜は診療日
    expect(nextRecall('2026-05-05', 6, isOpen)).toBe('2026-11-06'); // 11/5 は木曜で休診 → 11/6(金)
    expect(() => nextRecall('2026-05-05', 6, () => false)).toThrow(/診療日/);
    expect(() => nextRecall('2026-05-05', 0, isOpen)).toThrow();
    expect(() => nextRecall('2026-13-05', 3, isOpen)).toThrow(/invalid date/);
  });
});

describe('recallStatus', () => {
  const due = '2027-03-01';
  it('境の日: 案内の 14 日前・当日・猶予の最終日・その翌日・失効の最終日・その翌日', () => {
    expect(recallStatus(due, '2027-02-14')).toEqual({ state: 'not_yet', daysUntil: 15 });
    expect(recallStatus(due, '2027-02-15')).toEqual({ state: 'remind', daysUntil: 14 });
    expect(recallStatus(due, '2027-02-28')).toEqual({ state: 'remind', daysUntil: 1 });
    expect(recallStatus(due, '2027-03-01')).toEqual({ state: 'due', daysUntil: 0 });
    expect(recallStatus(due, '2027-03-15').state).toBe('due');
    expect(recallStatus(due, '2027-03-16').state).toBe('overdue');
    expect(recallStatus(due, '2028-03-01').state).toBe('overdue'); // 12 か月後の同日まで
    expect(recallStatus(due, '2028-03-02')).toMatchObject({ state: 'lapsed', daysUntil: -367 });
  });
  it('オプションで案内の時期・猶予・失効を変えられる。不正な値は例外', () => {
    expect(recallStatus(due, '2027-02-10', { remindDays: 30 }).state).toBe('remind');
    expect(recallStatus(due, '2027-03-02', { graceDays: 0 }).state).toBe('overdue');
    expect(recallStatus(due, '2027-09-02', { lapseMonths: 6 }).state).toBe('lapsed');
    expect(() => recallStatus(due, '2027-03-01', { graceDays: -1 })).toThrow();
  });
});

describe('contactPlan', () => {
  const due = '2027-03-01';
  it('案内の解禁日(目安日の 14 日前)から。前回の連絡から 14 日あける', () => {
    expect(contactPlan(due, '2027-02-01', [])).toMatchObject({ contactable: true, on: '2027-02-15', attempts: 0 });
    expect(contactPlan(due, '2027-02-20', [])).toMatchObject({ contactable: true, on: '2027-02-20' });
    expect(contactPlan(due, '2027-02-20', ['2027-02-18'])).toMatchObject({ contactable: true, on: '2027-03-04', attempts: 1 });
    expect(contactPlan(due, '2027-03-10', ['2027-02-18'])).toMatchObject({ on: '2027-03-10' });
  });
  it('前回のリコールの連絡は数えない。回数の上限・連絡拒否・失効・来院済みは連絡しない', () => {
    expect(contactPlan(due, '2027-02-20', ['2026-08-01', '2026-08-20', '2026-09-10'])).toMatchObject({ attempts: 0, contactable: true });
    expect(contactPlan(due, '2027-03-20', ['2027-02-16', '2027-03-02', '2027-03-16'])).toMatchObject({ contactable: false, reason: 'max_attempts', attempts: 3 });
    expect(contactPlan(due, '2027-02-20', [], { optOut: true })).toMatchObject({ contactable: false, reason: 'opt_out', on: null });
    expect(contactPlan(due, '2028-03-02', [])).toMatchObject({ contactable: false, reason: 'lapsed' });
    expect(contactPlan(due, '2027-02-20', [], { lastVisit: '2027-02-16' })).toMatchObject({ contactable: false, reason: 'already_visited' });
    expect(contactPlan(due, '2027-02-20', [], { lastVisit: '2026-09-01' })).toMatchObject({ contactable: true }); // 起点より前の来院は関係ない
    expect(contactPlan(due, '2027-02-20', [], { maxAttempts: 1 }).contactable).toBe(true);
    expect(() => contactPlan(due, '2027-02-20', [], { maxAttempts: 0 })).toThrow();
    expect(() => contactPlan(due, '2027-02-20', ['bad'])).toThrow(/invalid date/);
  });
});
