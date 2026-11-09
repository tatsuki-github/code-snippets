import { describe, expect, it } from 'vitest';
import { findSlots, normalizeSpans, subtractSpans, type Person, type Span } from '../scripts/catalog/biz-library/meetingSlots';

const S = (a: string, b: string): Span => ({ start: `2026-11-10T${a}:00+09:00`, end: `2026-11-10T${b}:00+09:00` });
const hhmm = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(11, 16);
const starts = (slots: ReturnType<typeof findSlots>) => slots.map((s) => hhmm(s.start));
const P = (id: string, free: Span[], optional = false): Person => ({ id, free, optional });

describe('normalizeSpans / subtractSpans', () => {
  it('重なる・接する区間をまとめる。逆転は例外', () => {
    const n = normalizeSpans([S('10:00', '11:00'), S('09:00', '10:00'), S('10:30', '12:00'), S('13:00', '14:00')]);
    expect(n.map(([a, b]) => `${hhmm(new Date(a).toISOString())}-${hhmm(new Date(b).toISOString())}`)).toEqual(['09:00-12:00', '13:00-14:00']);
    expect(() => normalizeSpans([S('10:00', '10:00')])).toThrow(RangeError);
    expect(() => normalizeSpans([{ start: '2026-11-10T10:00:00', end: '2026-11-10T11:00:00' }])).toThrow(RangeError);
  });
  it('営業時間から予定を引く: 端・中ほど・全体を覆う予定・範囲外の予定', () => {
    const free = subtractSpans([S('09:00', '18:00')], [S('08:00', '09:30'), S('12:00', '13:00'), S('17:00', '19:00'), S('20:00', '21:00')]);
    expect(free.map((f) => `${hhmm(f.start)}-${hhmm(f.end)}`)).toEqual(['09:30-12:00', '13:00-17:00']);
    expect(subtractSpans([S('09:00', '10:00')], [S('08:00', '11:00')])).toEqual([]);
    expect(subtractSpans([S('09:00', '10:00')], [])).toHaveLength(1);
  });
});

describe('findSlots', () => {
  it('全員の空きの共通部分から、所要時間が入る開始時刻を刻みごとに挙げる(終了ちょうどは可)', () => {
    const a = P('A', [S('09:00', '12:00')]); const b = P('B', [S('10:00', '13:00')]);
    expect(starts(findSlots([a, b], { durationMin: 60 }))).toEqual(['10:00', '10:30', '11:00']);
    expect(starts(findSlots([a, b], { durationMin: 120 }))).toEqual(['10:00']);
    expect(findSlots([a, b], { durationMin: 180 })).toEqual([]);
  });
  it('開始はキリのよい時刻にそろえる(空きが 10:15 から始まっても 10:30 から)', () => {
    expect(starts(findSlots([P('A', [S('10:15', '12:00')])], { durationMin: 30 }))).toEqual(['10:30', '11:00', '11:30']);
    expect(starts(findSlots([P('A', [S('10:15', '12:00')])], { durationMin: 30, stepMin: 15 }))).toEqual(['10:15', '10:30', '10:45', '11:00', '11:15', '11:30']);
  });
  it('前後のバッファ: 予定の前後に余裕が必要なら、空きの端いっぱいには入れない', () => {
    const a = P('A', [S('09:00', '12:00')]);
    expect(starts(findSlots([a], { durationMin: 60, bufferMin: 15 }))).toEqual(['09:30', '10:00', '10:30']); // 9:00 開始だと前の 15 分が空きの外
  });
  it('オプション参加者: 多く参加できる枠を先に。minOptional で足切り。欠席になる人を返す', () => {
    const a = P('A', [S('09:00', '13:00')]);
    const opt = P('O', [S('11:00', '13:00')], true);
    const r = findSlots([a, opt], { durationMin: 60 });
    expect(starts(r)).toEqual(['11:00', '11:30', '12:00', '09:00', '09:30', '10:00', '10:30']);
    expect(r[0]).toMatchObject({ attendees: ['A', 'O'], missingOptional: [] });
    expect(r[r.length - 1]).toMatchObject({ attendees: ['A'], missingOptional: ['O'] });
    expect(starts(findSlots([a, opt], { durationMin: 60, minOptional: 1 }))).toEqual(['11:00', '11:30', '12:00']);
  });
  it('期間の絞り込みと件数の上限', () => {
    const a = P('A', [S('09:00', '18:00')]);
    expect(starts(findSlots([a], { durationMin: 60, from: '2026-11-10T13:00:00+09:00', limit: 2 }))).toEqual(['13:00', '13:30']);
    expect(starts(findSlots([a], { durationMin: 60, to: '2026-11-10T10:00:00+09:00' }))).toEqual(['09:00']);
  });
  it('複数日にまたがる空き。必須の誰かが空いていなければ候補なし', () => {
    const day2 = (a: string, b: string): Span => ({ start: `2026-11-11T${a}:00+09:00`, end: `2026-11-11T${b}:00+09:00` });
    const a = P('A', [S('17:00', '18:00'), day2('09:00', '10:00')]); const b = P('B', [S('17:30', '18:00'), day2('09:30', '12:00')]);
    const r = findSlots([a, b], { durationMin: 30 });
    expect(r.map((s) => `${s.start.slice(5, 10)} ${hhmm(s.start)}`)).toEqual(['11-10 17:30', '11-11 09:30']);
    expect(findSlots([P('A', []), P('B', [S('09:00', '10:00')])], { durationMin: 30 })).toEqual([]);
  });
  it('入力の順に左右されない。異常系', () => {
    const a = P('A', [S('09:00', '12:00')]); const b = P('B', [S('10:00', '13:00')]); const o = P('O', [S('10:30', '12:00')], true);
    expect(findSlots([o, b, a], { durationMin: 60 })).toEqual(findSlots([a, b, o], { durationMin: 60 }));
    expect(() => findSlots([a, a], { durationMin: 60 })).toThrow('duplicate person id');
    expect(() => findSlots([o], { durationMin: 60 })).toThrow('required');
    expect(() => findSlots([a], { durationMin: 0 })).toThrow(RangeError);
    expect(() => findSlots([a], { durationMin: 30, stepMin: 0 })).toThrow(RangeError);
    expect(() => findSlots([a], { durationMin: 30, bufferMin: -1 })).toThrow(RangeError);
  });
});
