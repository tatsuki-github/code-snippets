import { describe, expect, it } from 'vitest';
import { agingBucket, agingReport, limitationStatus, overdueDays } from '../scripts/catalog/biz-library/receivables';

describe('aging', () => {
  it('期限当日は期限前、翌日から 1 日。30/31/60/61/90/91 の境目', () => {
    const b = (n: number) => agingBucket('2026-10-01', new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10));
    expect([0, 1, 30, 31, 60, 61, 90, 91].map(b)).toEqual(['not_due', 'd1_30', 'd1_30', 'd31_60', 'd31_60', 'd61_90', 'd61_90', 'd91_plus']);
    expect(overdueDays('2026-10-01', '2026-09-01')).toBe(0);
    expect(() => agingBucket('2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
  it('取引先ごとと全体を集計。残高 0 以下は除く', () => {
    const r = agingReport([
      { customerId: 'A', dueOn: '2026-08-31', balance: 100 }, { customerId: 'A', dueOn: '2026-10-31', balance: 50 },
      { customerId: 'B', dueOn: '2026-12-31', balance: 7 }, { customerId: 'B', dueOn: '2026-01-01', balance: 0 },
    ], '2026-11-09');
    expect(r.total).toEqual({ not_due: 7, d1_30: 50, d31_60: 0, d61_90: 100, d91_plus: 0 });
    expect(r.byCustomer.A).toMatchObject({ d1_30: 50, d61_90: 100 });
    expect(Object.keys(r.byCustomer)).toEqual(['A', 'B']);
    expect(() => agingReport([{ customerId: 'A', dueOn: '2026-08-31', balance: 1.5 }], '2026-11-09')).toThrow(RangeError);
  });
});

describe('limitationStatus', () => {
  const due = '2026-10-31';
  it('5 年: 応当日の前日に満了。完成日の当日までは進行中、翌日に完成', () => {
    expect(limitationStatus({ dueOn: due }, [], '2031-10-31')).toMatchObject({ expiresOn: '2031-10-31', status: 'running', remainingDays: 0 });
    expect(limitationStatus({ dueOn: due }, [], '2031-11-01')).toMatchObject({ status: 'expired', remainingDays: -1 });
  });
  it('閏日(2/29)が期限なら 5 年後は 2/28 に満了。月末期限もずれない', () => {
    expect(limitationStatus({ dueOn: '2028-02-29' }, [], '2028-03-01').expiresOn).toBe('2033-02-28');
    expect(limitationStatus({ dueOn: '2026-01-31' }, [], '2026-02-01').expiresOn).toBe('2031-01-31');
    expect(limitationStatus({ dueOn: '2026-10-31', years: 10 }, [], '2026-11-01').expiresOn).toBe('2036-10-31');
  });
  it('承認(一部の弁済)で更新。基準日より先の出来事は見ない', () => {
    const ev = [{ kind: 'acknowledge' as const, on: '2028-06-01' }];
    expect(limitationStatus({ dueOn: due }, ev, '2028-06-02')).toMatchObject({ expiresOn: '2033-06-01', status: 'running' });
    expect(limitationStatus({ dueOn: due }, ev, '2028-05-31').expiresOn).toBe('2031-10-31');
  });
  it('催告は 6 か月だけ猶予、1 回だけ。完成後の催告は効かない', () => {
    const a = limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2031-09-01' }], '2031-12-01');
    expect(a).toMatchObject({ expiresOn: '2032-03-01', status: 'running' });
    const twice = limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2031-09-01' }, { kind: 'demand', on: '2032-01-01' }], '2032-03-02');
    expect(twice.status).toBe('expired');
    expect(twice.notes.some((n) => n.includes('2 回目'))).toBe(true);
    const late = limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2031-12-01' }], '2031-12-02');
    expect(late.status).toBe('expired');
    // 早すぎる催告(猶予の末日が元の完成日より前)は延ばさない
    expect(limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2027-01-01' }], '2027-02-01').expiresOn).toBe('2031-10-31');
  });
  it('訴訟中は進行停止、確定判決で 10 年、判決なしの終了は 6 か月猶予', () => {
    const suit = { kind: 'suit' as const, on: '2030-01-10' };
    expect(limitationStatus({ dueOn: due }, [suit], '2040-01-01')).toMatchObject({ status: 'suspended', expiresOn: null, remainingDays: null });
    expect(limitationStatus({ dueOn: due }, [suit, { kind: 'judgment', on: '2031-03-01' }], '2031-03-02')).toMatchObject({ expiresOn: '2041-03-01', status: 'running' });
    expect(limitationStatus({ dueOn: due }, [suit, { kind: 'suit_ended', on: '2031-03-01' }], '2031-08-31').expiresOn).toBe('2031-09-01');
    // 完成してからの提訴は止められない
    expect(limitationStatus({ dueOn: due }, [{ kind: 'suit', on: '2032-01-01' }], '2032-02-01').status).toBe('expired');
  });
  it('同じ日は 承認 → 催告 の順。係属のない judgment は無視、不正な年・日付は例外', () => {
    const r = limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2028-06-01' }, { kind: 'acknowledge', on: '2028-06-01' }], '2028-06-02');
    expect(r.expiresOn).toBe('2033-06-01');
    const orphan = limitationStatus({ dueOn: due }, [{ kind: 'judgment', on: '2027-01-01' }], '2027-02-01');
    expect(orphan.expiresOn).toBe('2031-10-31');
    expect(orphan.notes).toEqual(['2027-01-01 係属中の訴訟がないため、判決の記録は無視']); // 黙って無視せず、理由を残す
    expect(() => limitationStatus({ dueOn: due, years: 0 }, [], '2027-01-01')).toThrow(RangeError);
    expect(() => limitationStatus({ dueOn: due }, [{ kind: 'demand', on: '2027-13-01' }], '2027-01-01')).toThrow(RangeError); // 不正な日付の出来事は黙って無視しない
    // 月末の催告: 8/31 の 6 か月後は 2/28(閏年でない年)
    expect(limitationStatus({ dueOn: '2026-08-31' }, [{ kind: 'demand', on: '2031-08-31' }], '2031-09-01').expiresOn).toBe('2032-02-29');
  });
});
