import { resolveNotification, sanitizeUserPrefs, type EventDef } from './notificationPrefs';

const defs: Record<string, EventDef> = {
  'security.login-new-device': { channels: ['email', 'push'], mandatory: true },
  'order.shipped': { channels: ['email', 'push', 'inapp'] },
  'marketing.sale': { channels: ['email'] },
};
const user = sanitizeUserPrefs({ 'order.shipped': { push: false }, 'security.login-new-device': { email: false } }, defs);
// セキュリティ通知の変更は取り除かれ、出荷通知の push だけ切れる

const quiet = { start: '22:00', end: '07:00', timezone: 'Asia/Tokyo' };
console.log(resolveNotification('order.shipped', { defs, user, quiet, now: new Date('2026-04-01T14:30:00Z') })); // 日本時間 23:30
// { channels: ['email', 'inapp'], deferUntilQuietEnds: [] }（push は利用者が切っている）
console.log(resolveNotification('security.login-new-device', { defs, user, quiet, now: new Date('2026-04-01T14:30:00Z') })); // email + push（夜でも送る）
