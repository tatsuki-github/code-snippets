import { describe, expect, it } from 'vitest';
import { addMonthsClamped, dueAfterInspection, dueStatus, nextDue, planWork } from '../scripts/catalog/biz-library/inspectionCycle';

describe('nextDue', () => {
  it('期限内(前倒しの許容内)は前回の期限から数える: 周期がずれない。月末は月末にそろえる', () => {
    expect(nextDue('2026-11-30', '2026-11-10', 12)).toEqual({ due: '2027-11-30', kind: 'on_time' });
    expect(nextDue('2026-11-30', '2026-11-30', 12)).toEqual({ due: '2027-11-30', kind: 'on_time' }); // 期限の当日
    expect(nextDue('2026-11-30', '2026-11-01', 12).kind).toBe('on_time'); // 29 日前
    expect(nextDue('2026-08-31', '2026-08-20', 6)).toEqual({ due: '2027-02-28', kind: 'on_time' });
    expect(addMonthsClamped('2028-02-29', 12)).toBe('2029-02-28');
  });
  it('期限を過ぎて実施したら実施日から。許容より早ければ(臨時の点検)実施日から', () => {
    expect(nextDue('2026-11-30', '2026-12-01', 12)).toEqual({ due: '2027-12-01', kind: 'late' });
    expect(nextDue('2026-11-30', '2026-06-15', 12)).toEqual({ due: '2027-06-15', kind: 'early' }); // 臨時の点検: 以降は実施日から数え直す
  });
  it('前倒しの許容の境界: 30 日前は許容内、31 日前は早すぎ', () => {
    expect(nextDue('2026-11-30', '2026-10-31', 12, { earlyDays: 30 }).kind).toBe('on_time'); // 11/30 − 30 日 = 10/31
    expect(nextDue('2026-11-30', '2026-10-30', 12, { earlyDays: 30 }).kind).toBe('early');
    expect(nextDue('2026-11-30', '2026-11-29', 12, { earlyDays: 0 }).kind).toBe('early');
  });
  it('不正な入力は例外', () => {
    expect(() => nextDue('2026-11-30', '2026-11-10', 0)).toThrow();
    expect(() => nextDue('2026-11-30', '2026-11-10', 12, { earlyDays: -1 })).toThrow();
    expect(() => nextDue('2026-02-30', '2026-11-10', 12)).toThrow(/invalid date/);
  });
});

describe('dueAfterInspection', () => {
  it('A・B は通常。C は周期の半分(最短 1 か月)で、通常より遠ければ通常。S は 14 日後の再点検', () => {
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'A')).toEqual({ due: '2027-11-30', kind: 'on_time', reason: 'normal' });
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'B').reason).toBe('normal');
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'C')).toEqual({ due: '2027-05-10', kind: 'on_time', reason: 'shortened' });
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 1, 'C')).toMatchObject({ due: '2026-12-10', reason: 'shortened' }); // 1 か月は半分にしても 1 か月
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'S')).toEqual({ due: '2026-11-24', kind: 'on_time', reason: 'follow_up' });
    expect(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'S', { followUpDays: 7 }).due).toBe('2026-11-17');
  });
  it('遅れて実施した C は実施日から数えた半分。不正な判定・日数は例外', () => {
    expect(dueAfterInspection('2026-11-30', '2026-12-15', 12, 'C')).toEqual({ due: '2027-06-15', kind: 'late', reason: 'shortened' });
    expect(() => dueAfterInspection('2026-11-30', '2026-11-10', 12, 'X' as never)).toThrow();
    expect(() => dueAfterInspection('2026-11-30', '2026-11-10', 12, 'S', { followUpDays: 0 })).toThrow();
  });
});

describe('dueStatus', () => {
  it('期限の前日・当日・翌日と、30 日前の境', () => {
    expect(dueStatus('2026-11-30', '2026-11-09')).toEqual({ state: 'soon', daysUntil: 21 });
    expect(dueStatus('2026-11-30', '2026-10-31')).toEqual({ state: 'soon', daysUntil: 30 });
    expect(dueStatus('2026-11-30', '2026-10-30')).toEqual({ state: 'ok', daysUntil: 31 });
    expect(dueStatus('2026-11-30', '2026-11-30')).toEqual({ state: 'soon', daysUntil: 0 });
    expect(dueStatus('2026-11-30', '2026-12-01')).toEqual({ state: 'overdue', daysUntil: -1 });
  });
});

describe('planWork', () => {
  const isWorkday = (d: string) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
  it('期限の近い順に、実施期間の最も早い稼働日で枠に空きのある日へ。上限を超えたら次の日へ', () => {
    const r = planWork([{ id: 'C', due: '2026-11-13', load: 2 }, { id: 'A', due: '2026-11-13' }, { id: 'B', due: '2026-11-13' }], { from: '2026-11-09', capacityPerDay: 2, isWorkday, earlyDays: 7 });
    // 期限が同じなら id 順(A→B→C)。A・B で 11/9 の枠 2 が埋まり、重さ 2 の C は次の稼働日 11/10 へ
    expect(r.map((x) => [x.id, x.planned])).toEqual([['C', '2026-11-10'], ['A', '2026-11-09'], ['B', '2026-11-09']]);
  });
  it('週末は入れない。期限の前に収まらない分は overflow(最初に空く日を示す)', () => {
    const r = planWork([{ id: 'A', due: '2026-11-13' }, { id: 'B', due: '2026-11-13' }, { id: 'C', due: '2026-11-09' }], { from: '2026-11-09', capacityPerDay: 1, isWorkday, earlyDays: 0 });
    expect(r.find((x) => x.id === 'C')).toMatchObject({ planned: '2026-11-09', overflow: false });
    expect(r.find((x) => x.id === 'A')).toMatchObject({ planned: '2026-11-13', overflow: false });
    expect(r.find((x) => x.id === 'B')).toMatchObject({ planned: null, overflow: true, plannedLate: '2026-11-16' }); // 11/13(金)は埋まり、土日を飛ばして月曜
  });
  it('期間の開始(from)より前の期限は、from 以降で最初に空く日(遅れ)', () => {
    expect(planWork([{ id: 'A', due: '2026-11-02' }], { from: '2026-11-09', capacityPerDay: 1, isWorkday })[0]).toMatchObject({ planned: null, overflow: true, plannedLate: '2026-11-09' });
  });
  it('入力の誤り: 重複 id・上限を超える重さ・上限 0・稼働日が無い', () => {
    const o = { from: '2026-11-09', capacityPerDay: 2, isWorkday };
    expect(() => planWork([{ id: 'A', due: '2026-11-13' }, { id: 'A', due: '2026-11-13' }], o)).toThrow(/duplicate/);
    expect(() => planWork([{ id: 'A', due: '2026-11-13', load: 3 }], o)).toThrow(/load/);
    expect(() => planWork([], { ...o, capacityPerDay: 0 })).toThrow();
    expect(planWork([{ id: 'A', due: '2026-11-13' }], { ...o, isWorkday: () => false })[0]).toMatchObject({ planned: null, overflow: true });
    expect(planWork([], o)).toEqual([]);
  });
});
