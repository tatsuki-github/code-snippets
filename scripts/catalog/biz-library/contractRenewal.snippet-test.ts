import { describe, expect, it } from 'vitest';
import { ContractError, addMonths, checkRenewal, periodAt, type Contract } from './contractRenewal';

const c = (over: Partial<Contract> = {}): Contract => ({ start: '2026-04-01', termMonths: 12, autoRenew: true, noticeDays: 30, ...over });

describe('contractRenewal', () => {
  it('月の加算は月末に丸める（閏年も）', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-05-31', -3)).toBe('2026-02-28');
  });
  it('契約期間は開始日から N か月後の前日まで。通知期限は終了日の N 日前（その日を含む）', () => {
    expect(periodAt(c(), 0)).toEqual({ index: 0, start: '2026-04-01', end: '2027-03-31', noticeDeadline: '2027-03-01' });
    expect(periodAt(c(), 1)).toEqual({ index: 1, start: '2027-04-01', end: '2028-03-31', noticeDeadline: '2028-03-01' });
  });
  it('更新期間が初回と違う契約（初回 24 か月・以後 12 か月）', () => {
    const x = c({ termMonths: 24, renewalTermMonths: 12 });
    expect(periodAt(x, 0).end).toBe('2028-03-31');
    expect(periodAt(x, 1)).toMatchObject({ start: '2028-04-01', end: '2029-03-31' });
    expect(periodAt(x, 2)).toMatchObject({ start: '2029-04-01', end: '2030-03-31' });
  });
  it('月末開始でも、更新を重ねても日付がずれない（常に最初の開始日から数える）', () => {
    const x = c({ start: '2026-01-31', termMonths: 1 });
    expect(periodAt(x, 0)).toMatchObject({ start: '2026-01-31', end: '2026-02-27' });
    expect(periodAt(x, 1)).toMatchObject({ start: '2026-02-28', end: '2026-03-30' });
    expect(periodAt(x, 2)).toMatchObject({ start: '2026-03-31', end: '2026-04-29' });
  });
  it('通知期限までの日数と状態: 余裕があれば ok、30 日以内なら due-soon、期限当日はまだ間に合う', () => {
    expect(checkRenewal(c(), '2026-12-01')).toMatchObject({ status: 'ok', daysUntilDeadline: 90, renewsInto: null });
    expect(checkRenewal(c(), '2027-01-15')).toMatchObject({ status: 'ok', daysUntilDeadline: 45 }); // 既定の知らせは 30 日前から
    expect(checkRenewal(c(), '2027-01-30')).toMatchObject({ status: 'due-soon', daysUntilDeadline: 30 });
    expect(checkRenewal(c(), '2027-01-15', { remindDays: 60 }).status).toBe('due-soon');
    expect(checkRenewal(c(), '2026-12-01', { remindDays: 60 }).status).toBe('ok');
    expect(checkRenewal(c(), '2027-03-01')).toMatchObject({ status: 'due-soon', daysUntilDeadline: 0 });
  });
  it('通知期限を過ぎたら notice-passed。自動更新なら次の期間に更新されることを示す', () => {
    const r = checkRenewal(c(), '2027-03-02');
    expect(r).toMatchObject({ status: 'notice-passed', daysUntilDeadline: -1, index: 0 });
    expect(r.renewsInto).toMatchObject({ start: '2027-04-01', end: '2028-03-31' });
  });
  it('終了日を過ぎたら、自動更新ならその次の期間として判定する。更新なしの契約は expired', () => {
    expect(checkRenewal(c(), '2027-04-01')).toMatchObject({ index: 1, start: '2027-04-01', status: 'ok' });
    expect(checkRenewal(c({ autoRenew: false }), '2027-04-01')).toMatchObject({ status: 'expired', renewsInto: null });
    expect(checkRenewal(c({ autoRenew: false }), '2027-03-02')).toMatchObject({ status: 'notice-passed', renewsInto: null });
  });
  it('開始前は not-started', () => {
    expect(checkRenewal(c(), '2026-03-01').status).toBe('not-started');
  });
  it('不正な日付・期間・通知日数は拒否する', () => {
    expect(() => periodAt(c({ start: '2026-02-30' }), 0)).toThrow('存在しない日付');
    expect(() => periodAt(c({ start: '2026/04/01' }), 0)).toThrow(ContractError);
    expect(() => periodAt(c({ termMonths: 0 }), 0)).toThrow(ContractError);
    expect(() => periodAt(c({ noticeDays: -1 }), 0)).toThrow(ContractError);
    expect(() => checkRenewal(c(), 'tomorrow')).toThrow(ContractError);
  });
});
