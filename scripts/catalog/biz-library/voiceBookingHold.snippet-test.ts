import { describe, expect, it } from 'vitest';
import { planVoiceBookingHold } from './voiceBookingHold';

type Rows = Parameters<typeof planVoiceBookingHold>[0];
const NOW = 1_000_000;
const req = (o: Partial<Parameters<typeof planVoiceBookingHold>[1]> = {}) => ({ tenant: 't1', calendar: 'c1', call: 'call-A', start: NOW + 3_600_000, end: NOW + 7_200_000, ...o });
const row = (o: Record<string, unknown> = {}) => ({ ...req(), state: 'confirmed', ...o }) as Rows[number];

describe('planVoiceBookingHold（電話予約: 通話の間だけ枠を仮押さえする）', () => {
  it('空いていれば仮押さえ（held）。期限は 3 分後、開始時刻が先ならその時刻', () => {
    const r = planVoiceBookingHold([], req(), NOW);
    expect(r).toEqual({ kind: 'hold', reservation: { ...req(), state: 'held', expiresAt: NOW + 180_000 } });
    const soon = planVoiceBookingHold([], req({ start: NOW + 60_000, end: NOW + 3_600_000 }), NOW);
    expect(soon.kind === 'hold' && soon.reservation.expiresAt).toBe(NOW + 60_000);
  });
  it('重なる確定済みの予約があれば busy。隣り合う（終了と開始が同じ）枠は重ならない', () => {
    expect(planVoiceBookingHold([row()], req({ call: 'call-B' }), NOW)).toEqual({ kind: 'busy' });
    expect(planVoiceBookingHold([row({ start: NOW + 7_200_000, end: NOW + 9_000_000 })], req(), NOW).kind).toBe('hold');
    expect(planVoiceBookingHold([row({ start: NOW + 1_000_000, end: NOW + 3_600_000 })], req(), NOW).kind).toBe('hold');
  });
  it('他の通話の仮押さえも期限内なら busy。期限が切れた仮押さえは無視して取れる（期限ちょうども切れ）', () => {
    const held = row({ state: 'held', call: 'call-B', expiresAt: NOW + 1 });
    expect(planVoiceBookingHold([held], req(), NOW)).toEqual({ kind: 'busy' });
    expect(planVoiceBookingHold([{ ...held, expiresAt: NOW } as Rows[number]], req(), NOW).kind).toBe('hold');
    expect(planVoiceBookingHold([{ ...held, expiresAt: NOW - 1 } as Rows[number]], req(), NOW).kind).toBe('hold');
  });
  it('同じ通話の同じ枠の再送は repeat（既存の予約をそのまま返す。二重に取らない）', () => {
    const mine = row({ state: 'held', call: 'call-A', expiresAt: NOW + 100_000 });
    expect(planVoiceBookingHold([mine], req(), NOW)).toEqual({ kind: 'repeat', reservation: mine });
  });
  it('同じ通話でも枠が違えば別の予約として扱い、重なれば busy', () => {
    const mine = row({ state: 'held', call: 'call-A', end: NOW + 5_400_000, expiresAt: NOW + 100_000 });
    expect(planVoiceBookingHold([mine], req(), NOW)).toEqual({ kind: 'busy' });
  });
  it('別のテナント・別のカレンダーの予約は見ない', () => {
    expect(planVoiceBookingHold([row({ tenant: 't2' }), row({ calendar: 'c2' })], req({ call: 'call-B' }), NOW).kind).toBe('hold');
  });
  it('過去・現在の開始、開始 >= 終了、ID なし、非整数の時刻は TypeError', () => {
    expect(() => planVoiceBookingHold([], req({ start: NOW, end: NOW + 100 }), NOW)).toThrow(TypeError);
    expect(() => planVoiceBookingHold([], req({ start: NOW + 10, end: NOW + 10 }), NOW)).toThrow(TypeError);
    expect(() => planVoiceBookingHold([], req({ call: '' }), NOW)).toThrow(TypeError);
    expect(() => planVoiceBookingHold([], req({ start: NOW + 1.5 }), NOW)).toThrow(TypeError);
    expect(() => planVoiceBookingHold([], req(), 1.5)).toThrow(TypeError);
  });
  it('同じテナント・カレンダーの不正な行（状態が不明・仮押さえに期限なし）は TypeError。別のカレンダーの不正な行は見ない', () => {
    expect(() => planVoiceBookingHold([row({ state: 'cancelled' })], req(), NOW)).toThrow(TypeError);
    expect(() => planVoiceBookingHold([row({ state: 'held' })], req(), NOW)).toThrow(TypeError); // expiresAt なし
    expect(planVoiceBookingHold([row({ calendar: 'other', state: 'cancelled' })], req(), NOW).kind).toBe('hold');
  });
});
