import { describe, expect, it } from 'vitest';
import { inQuietHours, resolveNotification, sanitizeUserPrefs, type EventDef } from './notificationPrefs';

const defs: Record<string, EventDef> = {
  sec: { channels: ['email', 'push'], mandatory: true },
  ship: { channels: ['email', 'push', 'inapp'] },
  alarm: { channels: ['push', 'sms'], urgent: true },
};
const quiet = { start: '22:00', end: '07:00', timezone: 'Asia/Tokyo' };
const jst = (h: number, m = 0) => new Date(Date.UTC(2026, 3, 1, h, m) - 9 * 3600_000); // 日本時間 h:m

describe('notificationPrefs', () => {
  it('静音時間: 22:00〜07:00（日またぎ）。境界は開始を含み終了を含まない', () => {
    expect(inQuietHours(jst(21, 59), quiet)).toBe(false);
    expect(inQuietHours(jst(22, 0), quiet)).toBe(true);
    expect(inQuietHours(jst(3, 0), quiet)).toBe(true);
    expect(inQuietHours(jst(6, 59), quiet)).toBe(true);
    expect(inQuietHours(jst(7, 0), quiet)).toBe(false);
    expect(inQuietHours(jst(12, 0), { start: '12:00', end: '13:00', timezone: 'Asia/Tokyo' })).toBe(true); // 日をまたがない
    expect(inQuietHours(jst(12, 0), { start: '08:00', end: '08:00', timezone: 'Asia/Tokyo' })).toBe(false);
    expect(() => inQuietHours(new Date(), { start: '25:00', end: '07:00', timezone: 'Asia/Tokyo' })).toThrow(RangeError);
  });
  it('タイムゾーンで判定する（UTC の昼でも日本は夜）', () => {
    const t = new Date('2026-04-01T14:00:00Z'); // JST 23:00
    expect(inQuietHours(t, quiet)).toBe(true);
    expect(inQuietHours(t, { ...quiet, timezone: 'UTC' })).toBe(false);
  });
  it('既定は全チャネル。利用者の設定が組織の既定より優先、組織の既定がシステムより優先', () => {
    expect(resolveNotification('ship', { defs }).channels).toEqual(['email', 'push', 'inapp']);
    expect(resolveNotification('ship', { defs, org: { ship: { push: false } } }).channels).toEqual(['email', 'inapp']);
    expect(resolveNotification('ship', { defs, org: { ship: { push: false } }, user: { ship: { push: true, email: false } } }).channels).toEqual(['push', 'inapp']);
  });
  it('必須の通知は利用者・組織が切っていても送り、夜も保留しない', () => {
    const d = resolveNotification('sec', { defs, user: { sec: { email: false, push: false } }, org: { sec: { email: false } }, quiet, now: jst(23) });
    expect(d).toEqual({ channels: ['email', 'push'], deferUntilQuietEnds: [] });
  });
  it('夜は push / sms を保留し、メールとアプリ内は送る。緊急は保留しない', () => {
    expect(resolveNotification('ship', { defs, quiet, now: jst(23) })).toEqual({ channels: ['email', 'inapp'], deferUntilQuietEnds: ['push'] });
    expect(resolveNotification('ship', { defs, quiet, now: jst(9) }).deferUntilQuietEnds).toEqual([]);
    expect(resolveNotification('alarm', { defs, quiet, now: jst(23) })).toEqual({ channels: ['push', 'sms'], deferUntilQuietEnds: [] });
  });
  it('未定義のイベントは例外', () => {
    expect(() => resolveNotification('nope', { defs })).toThrow();
  });
  it('保存前の整形: 必須・未定義のイベントと、定義に無いチャネル・真偽値以外を落とす', () => {
    const out = sanitizeUserPrefs(
      { sec: { email: false }, ship: { push: false, sms: true, email: 'no' as unknown as boolean }, ghost: { email: true } },
      defs,
    );
    expect(out).toEqual({ ship: { push: false } });
  });
});
