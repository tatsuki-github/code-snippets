import { describe, expect, it } from 'vitest';
import { addBusinessMinutes, businessMinutesBetween, dueWithPauses } from '../scripts/catalog/biz-library/slaClock';

const cal = { open: '09:30', close: '18:00', lunch: { from: '12:00', to: '13:00' } };
const j = (s: string) => new Date(`${s}+09:00`);
const show = (d: Date | null) => d && new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');

describe('slaClock', () => {
  it('営業時間内の受付は同日、昼休みをまたぐと昼休み分だけ後ろへ', () => {
    expect(show(addBusinessMinutes(j('2026-11-09T10:00:00'), 60, cal))).toBe('2026-11-09 11:00');
    expect(show(addBusinessMinutes(j('2026-11-09T11:30:00'), 60, cal))).toBe('2026-11-09 13:30');
  });
  it('金曜の夕方 → 土日を飛ばして月曜。休業日(祝日 11/3 文化の日・11/23)も飛ばす', () => {
    expect(show(addBusinessMinutes(j('2026-11-06T17:00:00'), 240, cal))).toBe('2026-11-09 13:30');
    expect(show(addBusinessMinutes(j('2026-11-02T17:30:00'), 60, cal))).toBe('2026-11-04 10:00');
    expect(show(addBusinessMinutes(j('2026-11-20T17:30:00'), 60, cal))).toBe('2026-11-24 10:00');
  });
  it('営業時間外・休業日の受付は次の始業から数える。0 分は始業(または受付時刻)', () => {
    expect(show(addBusinessMinutes(j('2026-11-07T10:00:00'), 60, cal))).toBe('2026-11-09 10:30');
    expect(show(addBusinessMinutes(j('2026-11-09T08:00:00'), 30, cal))).toBe('2026-11-09 10:00');
    expect(show(addBusinessMinutes(j('2026-11-09T18:30:00'), 30, cal))).toBe('2026-11-10 10:00');
    expect(show(addBusinessMinutes(j('2026-11-09T10:00:00'), 0, cal))).toBe('2026-11-09 10:00');
  });
  it('ちょうど終業で終わる場合は当日の終業(翌日にしない)', () => {
    expect(show(addBusinessMinutes(j('2026-11-09T17:00:00'), 60, cal))).toBe('2026-11-09 18:00');
    expect(show(addBusinessMinutes(j('2026-11-09T17:00:00'), 61, cal))).toBe('2026-11-10 09:31');
  });
  it('経過した営業時間と期限の計算が往復で一致する', () => {
    const s = j('2026-11-06T15:00:00');
    for (const m of [1, 59, 60, 240, 480, 2000]) expect(businessMinutesBetween(s, addBusinessMinutes(s, m, cal), cal)).toBe(m);
    expect(businessMinutesBetween(j('2026-11-09T09:30:00'), j('2026-11-09T18:00:00'), cal)).toBe(450);
    expect(businessMinutesBetween(j('2026-11-09T18:00:00'), j('2026-11-09T09:30:00'), cal)).toBe(0);
  });
  it('停止区間(返信待ち)は経過に数えない。重なる停止を二重に引かない。停止中は期限なし', () => {
    const s = j('2026-11-09T09:30:00'), e = j('2026-11-09T18:00:00');
    const p = [{ from: j('2026-11-09T14:00:00'), to: j('2026-11-09T16:00:00') }];
    expect(businessMinutesBetween(s, e, cal, p)).toBe(450 - 120);
    expect(businessMinutesBetween(s, e, cal, [...p, { from: j('2026-11-09T15:00:00'), to: j('2026-11-09T17:00:00') }])).toBe(450 - 180);
    expect(businessMinutesBetween(s, e, cal, [{ from: j('2026-11-09T16:00:00') }])).toBe(450 - 120);
    expect(dueWithPauses(s, 60, cal, [{ from: j('2026-11-09T10:00:00') }])).toBeNull();
  });
  it('dueWithPauses: 停止の分だけ期限が後ろへずれ、その間の経過は求めた分に一致する', () => {
    const s = j('2026-11-09T10:00:00');
    const p = [{ from: j('2026-11-09T11:00:00'), to: j('2026-11-09T15:00:00') }];
    const due = dueWithPauses(s, 240, cal, p)!;
    expect(show(due)).toBe('2026-11-09 18:00');
    expect(businessMinutesBetween(s, due, cal, p)).toBe(240);
    expect(show(dueWithPauses(s, 60, cal, []))).toBe('2026-11-09 11:00');
  });
  it('不正な設定・入力は例外', () => {
    expect(() => addBusinessMinutes(new Date(), -1, cal)).toThrow(RangeError);
    expect(() => addBusinessMinutes(new Date(), 10, { open: '18:00', close: '09:00' })).toThrow(RangeError);
    expect(() => addBusinessMinutes(new Date(), 10, { open: '9:30', close: '18:00' })).toThrow(RangeError);
    expect(() => addBusinessMinutes(new Date(), 10, { ...cal, lunch: { from: '08:00', to: '13:00' } })).toThrow(RangeError);
  });
});
