import { describe, expect, it } from 'vitest';
import { canAssign, checkRoster, type Duty } from '../scripts/catalog/biz-library/dutyRoster';

const D = (id: string, start: string, end: string, minutes?: number): Duty => ({ id, start: `${start}+09:00`, end: `${end}+09:00`, ...(minutes !== undefined ? { minutes } : {}) });
const kinds = (v: { rule: string; dutyId: string }[]) => v.map((x) => `${x.rule}:${x.dutyId}`);

describe('dutyRoster', () => {
  it('勤務間インターバル: 11 時間ちょうどは可、1 分足りなければ違反。重なりは別の違反', () => {
    const rules = { minRestMin: 660 };
    expect(checkRoster([D('a', '2026-11-09T06:00:00', '2026-11-09T14:00:00'), D('b', '2026-11-10T01:00:00', '2026-11-10T09:00:00')], rules)).toEqual([]);
    const v = checkRoster([D('a', '2026-11-09T06:00:00', '2026-11-09T14:00:00'), D('b', '2026-11-10T00:59:00', '2026-11-10T09:00:00')], rules);
    expect(kinds(v)).toEqual(['rest:b']);
    expect(v[0]!.detail).toMatchObject({ restMin: 659, required: 660, after: 'a' });
    expect(kinds(checkRoster([D('a', '2026-11-09T06:00:00', '2026-11-09T14:00:00'), D('b', '2026-11-09T13:00:00', '2026-11-09T20:00:00')], rules))).toEqual(['overlap:b']);
  });
  it('長い勤務に包まれた短い勤務も、最も遅く終わる勤務との間で判定する', () => {
    const v = checkRoster([D('long', '2026-11-09T00:00:00', '2026-11-09T20:00:00'), D('inner', '2026-11-09T02:00:00', '2026-11-09T04:00:00'), D('next', '2026-11-09T23:00:00', '2026-11-10T03:00:00')], { minRestMin: 660 });
    expect(kinds(v)).toEqual(['overlap:inner', 'rest:next']);
  });
  it('1 勤務の長さ', () => {
    expect(kinds(checkRoster([D('a', '2026-11-09T06:00:00', '2026-11-09T20:01:00')], { maxDutyMin: 14 * 60 }))).toEqual(['duty_length:a']);
    expect(checkRoster([D('a', '2026-11-09T06:00:00', '2026-11-09T20:00:00')], { maxDutyMin: 14 * 60 })).toEqual([]);
  });
  it('連続勤務日数: 7 日目で違反。日をまたぐ勤務は両方の日。休みを挟めばリセット', () => {
    const days = (from: number, n: number) => Array.from({ length: n }, (_, i) => D(`d${from + i}`, `2026-11-${String(from + i).padStart(2, '0')}T09:00:00`, `2026-11-${String(from + i).padStart(2, '0')}T17:00:00`));
    expect(checkRoster(days(1, 6), { maxConsecutiveDays: 6 })).toEqual([]);
    const v = checkRoster(days(1, 7), { maxConsecutiveDays: 6 });
    expect(kinds(v)).toEqual(['consecutive_days:d7']);
    expect(v[0]!.detail).toMatchObject({ date: '2026-11-07', days: 7 });
    expect(checkRoster([...days(1, 6), ...days(8, 6)], { maxConsecutiveDays: 6 })).toEqual([]);
    // 夜勤(11/1 22:00〜11/2 6:00)は 2 日分。2〜6 日の日勤が続くと 6 日連続の 1 日目が 11/1
    const night = [D('n', '2026-11-01T22:00:00', '2026-11-02T06:00:00'), ...days(3, 5)];
    expect(kinds(checkRoster(night, { maxConsecutiveDays: 6 }))).toEqual(['consecutive_days:d7']);
  });
  it('直近 n 日の勤務時間の上限: 乗務時間(minutes)で数える。窓の外は数えない', () => {
    const fly = (id: string, day: number) => D(id, `2026-11-${String(day).padStart(2, '0')}T09:00:00`, `2026-11-${String(day).padStart(2, '0')}T17:00:00`, 300); // 拘束 8 時間、乗務 5 時間
    const rules = { windows: [{ days: 3, maxMin: 600 }] };
    expect(checkRoster([fly('a', 1), fly('b', 2)], rules)).toEqual([]); // 10 時間ちょうど
    expect(kinds(checkRoster([fly('a', 1), fly('b', 2), fly('c', 3)], rules))).toEqual(['window_minutes:c']);
    expect(checkRoster([fly('a', 1), fly('b', 2), fly('c', 4)], rules)).toEqual([]); // 11/1 は 3 日の窓の外
  });
  it('深夜勤務(22:00〜翌 5:00 にかかる)の回数', () => {
    const night = (id: string, d: number) => D(id, `2026-11-${String(d).padStart(2, '0')}T21:59:00`, `2026-11-${String(d + 1).padStart(2, '0')}T06:00:00`);
    const rules = { nightLimit: { days: 7, maxCount: 2 } };
    expect(checkRoster([night('a', 1), night('b', 3)], rules)).toEqual([]);
    expect(kinds(checkRoster([night('a', 1), night('b', 3), night('c', 5)], rules))).toEqual(['night_count:c']);
    // 22:00 にかからない遅番、5:00 を過ぎてから始まる早番は深夜でない
    expect(checkRoster([D('x', '2026-11-01T13:00:00', '2026-11-01T22:00:00'), D('y', '2026-11-02T05:00:00', '2026-11-02T13:00:00'), D('z', '2026-11-03T13:00:00', '2026-11-03T22:00:00')], { nightLimit: { days: 7, maxCount: 0 } })).toEqual([]);
  });
  it('休日の確保: 任意の 7 日のうち休みが 1 日以上', () => {
    const w = (n: number) => Array.from({ length: n }, (_, i) => D(`d${i + 1}`, `2026-11-${String(i + 1).padStart(2, '0')}T09:00:00`, `2026-11-${String(i + 1).padStart(2, '0')}T17:00:00`));
    expect(checkRoster(w(6), { daysOff: { days: 7, off: 1 } })).toEqual([]);
    expect(kinds(checkRoster(w(7), { daysOff: { days: 7, off: 1 } }))).toEqual(['days_off:d7']);
  });
  it('canAssign: 足したことで新しく出る違反だけ返す。足す前からの違反は責めない', () => {
    const base = [D('a', '2026-11-09T06:00:00', '2026-11-09T14:00:00'), D('bad', '2026-11-09T15:00:00', '2026-11-09T20:00:00')];
    const rules = { minRestMin: 660 };
    expect(kinds(checkRoster(base, rules))).toEqual(['rest:bad']);
    expect(canAssign(base, D('c', '2026-11-12T06:00:00', '2026-11-12T14:00:00'), rules)).toEqual({ ok: true, violations: [] });
    const r = canAssign(base, D('c', '2026-11-10T01:00:00', '2026-11-10T08:00:00'), rules);
    expect(r.ok).toBe(false);
    expect(kinds(r.violations)).toEqual(['rest:c']);
  });
  it('異常系: 終了が開始以前・タイムゾーン無し・id 重複・不正な規則', () => {
    expect(() => checkRoster([D('a', '2026-11-09T10:00:00', '2026-11-09T10:00:00')], {})).toThrow(RangeError);
    expect(() => checkRoster([{ id: 'a', start: '2026-11-09T10:00:00', end: '2026-11-09T12:00:00' }], {})).toThrow(RangeError);
    expect(() => checkRoster([D('a', '2026-11-09T10:00:00', '2026-11-09T11:00:00'), D('a', '2026-11-10T10:00:00', '2026-11-10T11:00:00')], {})).toThrow('duplicate duty id');
    expect(() => checkRoster([], { minRestMin: -1 })).toThrow(RangeError);
    expect(() => checkRoster([], { windows: [{ days: 0, maxMin: 1 }] })).toThrow(RangeError);
    expect(() => checkRoster([], { daysOff: { days: 7, off: 8 } })).toThrow(RangeError);
    expect(checkRoster([], { minRestMin: 1 })).toEqual([]);
  });
  it('入力の順に左右されない', () => {
    const ds = [D('a', '2026-11-09T06:00:00', '2026-11-09T14:00:00'), D('b', '2026-11-09T15:00:00', '2026-11-09T20:00:00'), D('c', '2026-11-10T00:00:00', '2026-11-10T05:00:00')];
    expect(checkRoster([...ds].reverse(), { minRestMin: 660 })).toEqual(checkRoster(ds, { minRestMin: 660 }));
  });
});
