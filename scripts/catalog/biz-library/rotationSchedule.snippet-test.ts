import { describe, expect, it } from 'vitest';
import { RotationError, applyOverrides, generateRotation, whoIsOn } from './rotationSchedule';

const people = ['a', 'b', 'c'];

describe('rotationSchedule', () => {
  it('7 日ずつ順番に割り当てる。最後の区間は end で切る', () => {
    const { shifts } = generateRotation({ people, start: '2026-06-01', end: '2026-06-24' });
    expect(shifts).toEqual([
      { person: 'a', from: '2026-06-01', to: '2026-06-07' }, { person: 'b', from: '2026-06-08', to: '2026-06-14' },
      { person: 'c', from: '2026-06-15', to: '2026-06-21' }, { person: 'a', from: '2026-06-22', to: '2026-06-24' },
    ]);
  });
  it('入れない人は飛ばして次の人へ。期間が 1 日でも重なれば不可', () => {
    const { shifts } = generateRotation({ people, start: '2026-06-01', end: '2026-06-21', unavailable: { b: [{ from: '2026-06-14', to: '2026-06-20' }] } });
    expect(shifts.map((s) => s.person)).toEqual(['a', 'c', 'a']); // 2 週目: b は 14 日だけ重なるが不可 → c。3 週目は c の次で a（連続回避）
  });
  it('同じ人が連続しない（2 人以上のとき）。2 人だけなら交互', () => {
    const { shifts } = generateRotation({ people: ['x', 'y'], start: '2026-06-01', end: '2026-06-28' });
    expect(shifts.map((s) => s.person)).toEqual(['x', 'y', 'x', 'y']);
  });
  it('全員が入れない区間は person が null。連続を避けると誰もいないときは連続を許す', () => {
    const all = Object.fromEntries(people.map((p) => [p, [{ from: '2026-06-08', to: '2026-06-14' }]]));
    expect(generateRotation({ people, start: '2026-06-01', end: '2026-06-14', unavailable: all }).shifts[1]!.person).toBeNull();
    const r = generateRotation({ people: ['x', 'y'], start: '2026-06-01', end: '2026-06-14', unavailable: { y: [{ from: '2026-06-08', to: '2026-06-14' }] } });
    expect(r.shifts.map((s) => s.person)).toEqual(['x', 'x']);
  });
  it('担当日数の偏りを抑える（休暇で偏った人を後で多めに）', () => {
    const { load } = generateRotation({ people, start: '2026-06-01', end: '2026-08-30', unavailable: { a: [{ from: '2026-06-01', to: '2026-06-14' }] } });
    const v = Object.values(load);
    expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(14);
    expect(v.reduce((s, x) => s + x, 0)).toBe(91); // 全日が割り当て済み
  });
  it('担当を引く・交代を重ねる', () => {
    const { shifts } = generateRotation({ people, start: '2026-06-01', end: '2026-06-21' });
    expect(whoIsOn(shifts, '2026-06-07')).toBe('a');
    expect(whoIsOn(shifts, '2026-06-08')).toBe('b');
    expect(whoIsOn(shifts, '2026-07-01')).toBeUndefined();
    const merged = applyOverrides(shifts as { person: string; from: string; to: string }[], [{ person: 'c', from: '2026-06-02', to: '2026-06-03' }]);
    expect(merged.slice(0, 3)).toEqual([
      { person: 'a', from: '2026-06-01', to: '2026-06-01' }, { person: 'c', from: '2026-06-02', to: '2026-06-03' }, { person: 'a', from: '2026-06-04', to: '2026-06-07' },
    ]);
  });
  it('不正な入力は例外', () => {
    expect(() => generateRotation({ people: [], start: '2026-06-01', end: '2026-06-02' })).toThrow(RotationError);
    expect(() => generateRotation({ people: ['a', 'a'], start: '2026-06-01', end: '2026-06-02' })).toThrow(RotationError);
    expect(() => generateRotation({ people, start: '2026-06-10', end: '2026-06-01' })).toThrow(RotationError);
    expect(() => generateRotation({ people, start: '2026-02-30', end: '2026-06-01' })).toThrow(RotationError);
    expect(() => generateRotation({ people, start: '2026-06-01', end: '2026-06-02', shiftDays: 0 })).toThrow(RotationError);
  });
});
