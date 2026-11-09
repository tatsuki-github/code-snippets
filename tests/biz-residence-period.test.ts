import { describe, expect, it } from 'vitest';
import { canWork, expiryAlerts, remainingToCap, renewalWindow, specialPeriodEnd, totalStay } from '../scripts/catalog/biz-library/residencePeriod';

describe('renewalWindow', () => {
  it('満了日の 3 か月前から満了日まで(月末の応当日は月末にそろえる)。短い期間は開始日から', () => {
    expect(renewalWindow('2026-04-01', '2027-03-31')).toEqual({ opensOn: '2026-12-31', closesOn: '2027-03-31' });
    expect(renewalWindow('2026-04-01', '2026-11-30')).toEqual({ opensOn: '2026-08-30', closesOn: '2026-11-30' });
    expect(renewalWindow('2026-04-01', '2026-05-31')).toEqual({ opensOn: '2026-04-01', closesOn: '2026-05-31' }); // 3 か月未満
    expect(() => renewalWindow('2026-04-01', '2026-03-31')).toThrow(RangeError);
    expect(() => renewalWindow('2026-02-30', '2027-03-31')).toThrow(RangeError);
  });
});

describe('specialPeriodEnd / canWork', () => {
  const until = '2026-12-31';
  it('期限までは就労可。期限を過ぎて申請がなければ不可', () => {
    expect(canWork(until, '2026-12-31')).toEqual({ ok: true, reason: 'valid' });
    expect(canWork(until, '2027-01-01')).toEqual({ ok: false, reason: 'expired' });
    expect(specialPeriodEnd(until, null)).toBeNull();
  });
  it('期限までに申請していれば特例期間(満了日から 2 か月まで、処分があればその日まで)', () => {
    const app = { appliedOn: '2026-12-20' };
    expect(specialPeriodEnd(until, app)).toBe('2027-02-28');
    expect(canWork(until, '2027-02-28', app)).toEqual({ ok: true, reason: 'special_period' });
    expect(canWork(until, '2027-03-01', app)).toEqual({ ok: false, reason: 'expired' });
    // 処分があった日からは不可(許可なら新しい在留期限で別に管理する)
    const decided = { appliedOn: '2026-12-20', decidedOn: '2027-01-20' };
    expect(specialPeriodEnd(until, decided)).toBe('2027-01-20');
    expect(canWork(until, '2027-01-19', decided)).toEqual({ ok: true, reason: 'special_period' });
    expect(canWork(until, '2027-01-20', decided)).toEqual({ ok: false, reason: 'decided' });
    // 満了日の翌日以降の申請は特例の対象外。満了日当日の申請は対象
    expect(canWork(until, '2027-01-02', { appliedOn: '2027-01-01' })).toEqual({ ok: false, reason: 'expired' });
    expect(canWork(until, '2027-01-02', { appliedOn: '2026-12-31' })).toEqual({ ok: true, reason: 'special_period' });
  });
  it('処分が 2 か月より後でも、2 か月を過ぎれば不可', () => {
    expect(specialPeriodEnd('2026-12-31', { appliedOn: '2026-12-01', decidedOn: '2027-05-01' })).toBe('2027-02-28');
  });
});

describe('totalStay / remainingToCap', () => {
  it('両端を含む期間の年月日の和。30 日で 1 か月に繰り上げる', () => {
    expect(totalStay([{ from: '2022-04-01', to: '2023-03-31' }])).toEqual({ months: 12, days: 0 });
    expect(totalStay([{ from: '2022-04-01', to: '2022-04-30' }, { from: '2022-06-01', to: '2022-06-30' }])).toEqual({ months: 2, days: 0 });
    expect(totalStay([{ from: '2022-04-01', to: '2022-04-20' }, { from: '2022-06-01', to: '2022-06-20' }])).toEqual({ months: 1, days: 10 }); // 20 + 20 日 = 1 か月 10 日
    expect(totalStay([{ from: '2026-01-31', to: '2026-03-01' }])).toEqual({ months: 1, days: 2 }); // 1/31 → 2/28(月末にそろえた 1 か月)+ 残り 2 日(2/28 の翌日から 3/1 まで)
    expect(totalStay([])).toEqual({ months: 0, days: 0 });
    expect(() => totalStay([{ from: '2026-05-02', to: '2026-05-01' }])).toThrow(RangeError);
  });
  it('特定技能 1 号の通算 5 年(60 か月)までの残り。超過の判定', () => {
    const periods = [{ from: '2022-04-01', to: '2024-03-31' }, { from: '2024-04-01', to: '2025-03-31' }];
    expect(remainingToCap(periods, 60)).toEqual({ usedMonths: 36, usedDays: 0, remainingMonths: 24, remainingDays: 0, exceeded: false });
    expect(remainingToCap([{ from: '2021-04-01', to: '2026-03-31' }], 60)).toMatchObject({ remainingMonths: 0, remainingDays: 0, exceeded: false });
    expect(remainingToCap([{ from: '2021-04-01', to: '2026-04-01' }], 60)).toMatchObject({ exceeded: true });
    expect(remainingToCap([{ from: '2021-04-01', to: '2025-12-15' }], 60)).toMatchObject({ usedMonths: 56, usedDays: 15, remainingMonths: 3, remainingDays: 15 });
    expect(() => remainingToCap([], 0)).toThrow(RangeError);
  });
});

describe('expiryAlerts', () => {
  const people = [
    { id: 'expired', periodStart: '2025-04-01', validUntil: '2026-03-31' },
    { id: 'apply', periodStart: '2026-04-01', validUntil: '2027-03-31' },
    { id: 'soon', periodStart: '2026-07-01', validUntil: '2027-06-30' },
    { id: 'far', periodStart: '2026-11-01', validUntil: '2028-10-31' },
    { id: 'applied', periodStart: '2026-04-01', validUntil: '2027-03-31', application: { appliedOn: '2027-01-05' } },
    { id: 'special', periodStart: '2025-04-01', validUntil: '2026-12-31', application: { appliedOn: '2026-12-20' } },
  ];
  it('期限切れ・申請を始める時期・間もなく申請の時期を、期限の近い順に。申請済みや余裕のある人は出さない', () => {
    const a = expiryAlerts(people, '2027-01-10', 80); // soon の申請開始(2027-03-30)まで 79 日
    expect(a.map((x) => [x.id, x.kind])).toEqual([['expired', 'expired'], ['apply', 'apply_now'], ['soon', 'window_soon']]);
    expect(a[1]).toMatchObject({ daysLeft: 80, validUntil: '2027-03-31' });
    expect(expiryAlerts(people, '2027-01-10', 60).map((x) => x.id)).toEqual(['expired', 'apply']); // soon は申請の開始まで 79 日 > 60 日
  });
  it('特例期間を過ぎた人は期限切れ', () => {
    expect(expiryAlerts(people, '2027-03-05', 0).find((x) => x.id === 'special')).toMatchObject({ kind: 'expired' });
    expect(expiryAlerts(people, '2027-01-10', 0).find((x) => x.id === 'special')).toBeUndefined();
  });
});
