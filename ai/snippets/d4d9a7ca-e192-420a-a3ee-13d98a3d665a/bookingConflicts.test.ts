import { describe, expect, it } from 'vitest';
import { BookingError, canBook, findOverbooked, type Booking } from './bookingConflicts';

const b = (id: string, start: number, end: number, resource = 'R1'): Booking => ({ id, resource, start, end });

describe('bookingConflicts', () => {
  it('同じ資源で時間帯が重なる予約を、重なった期間と予約 ID で返す', () => {
    expect(findOverbooked([b('a', 0, 60), b('b', 30, 90)])).toEqual([{ resource: 'R1', start: 30, end: 60, ids: ['a', 'b'] }]);
  });
  it('終了と次の開始が同時刻なら重ならない（開始以上・終了未満）', () => {
    expect(findOverbooked([b('a', 0, 60), b('b', 60, 120)])).toEqual([]);
  });
  it('別の資源は重なっても問題ない', () => {
    expect(findOverbooked([b('a', 0, 60, 'R1'), b('b', 0, 60, 'R2')])).toEqual([]);
  });
  it('後片付けの時間（buffer）を終了の後ろに足して占有とみなす', () => {
    expect(findOverbooked([b('a', 0, 60), b('b', 70, 120)], { buffer: 15 })).toEqual([{ resource: 'R1', start: 70, end: 75, ids: ['a', 'b'] }]);
    expect(findOverbooked([b('a', 0, 60), b('b', 75, 120)], { buffer: 15 })).toEqual([]);
  });
  it('同時利用数（capacity）まで重なるのは許し、超えた期間だけ返す', () => {
    const three = [b('a', 0, 100), b('b', 10, 100), b('c', 50, 100)];
    expect(findOverbooked(three, { capacity: 2 })).toEqual([{ resource: 'R1', start: 50, end: 100, ids: ['a', 'b', 'c'] }]);
    expect(findOverbooked([b('a', 0, 100), b('b', 10, 100)], { capacity: 2 })).toEqual([]);
    expect(findOverbooked(three, { capacity: { R1: 3 } })).toEqual([]);
    expect(findOverbooked(three, { capacity: { R2: 3 } }).length).toBe(1); // R1 は既定の 1
  });
  it('離れた複数の重なりは、別の期間として返す', () => {
    const r = findOverbooked([b('a', 0, 50), b('b', 40, 80), b('c', 200, 300), b('d', 250, 260)]);
    expect(r.map((p) => [p.start, p.end, p.ids])).toEqual([[40, 50, ['a', 'b']], [250, 260, ['c', 'd']]]);
  });
  it('新しい予約を入れられるか: 関わる重複だけを見て、重なる相手の ID を返す（既存どうしの重複は無視）', () => {
    const existing = [b('x', 0, 100), b('y', 50, 150), b('z', 300, 400)];
    expect(canBook(existing, b('n', 200, 250))).toEqual({ ok: true, conflictsWith: [] });
    expect(canBook(existing, b('n', 90, 120))).toEqual({ ok: false, conflictsWith: ['x', 'y'] });
    expect(canBook(existing, b('n', 350, 360))).toEqual({ ok: false, conflictsWith: ['z'] });
  });
  it('不正な入力（時間帯が逆・ID の重複・同時利用数 0・負の buffer）は拒否する', () => {
    expect(() => findOverbooked([b('a', 10, 10)])).toThrow(BookingError);
    expect(() => findOverbooked([b('a', 10, 5)])).toThrow('時間帯');
    expect(() => findOverbooked([b('a', 0, 1), b('a', 2, 3)])).toThrow('重複');
    expect(() => findOverbooked([b('a', 0, 1)], { capacity: 0 })).toThrow('同時利用数');
    expect(() => findOverbooked([b('a', 0, 1)], { buffer: -1 })).toThrow(BookingError);
    expect(() => findOverbooked([{ id: 'a', resource: '', start: 0, end: 1 }])).toThrow(BookingError);
  });
});
