import { acquireSlot, canPlay, type Grant } from './mediaAccess';

const movie = { id: 'm1', plans: ['premium'] };
const grants: Grant[] = [
  { id: 'g1', kind: 'rental', contentId: 'm1', at: '2026-11-01T10:00:00+09:00', windowDays: 14, playHours: 48 },
  { id: 'g2', kind: 'subscription', plan: 'premium', from: '2026-10-15T00:00:00+09:00', until: '2026-11-15T00:00:00+09:00', graceDays: 3 },
];
// 見放題が有効なので、レンタルの再生開始を記録せずに見られる
console.log(canPlay(grants, movie, '2026-11-09T21:00:00+09:00'));
// 見放題の期間を過ぎるとレンタルの視聴期間(購入から 14 日)に切り替わり、初回再生を記録する
console.log(canPlay(grants, movie, '2026-11-14T21:00:00+09:00'));

// 同時視聴は 2 枠。3 つ目は断る
let s = acquireSlot([], { sessionId: 'a', deviceId: 'tv' }, 1000, { limit: 2, ttlMs: 60_000 });
if (s.ok) s = acquireSlot(s.sessions, { sessionId: 'b', deviceId: 'phone' }, 2000, { limit: 2, ttlMs: 60_000 });
if (s.ok) console.log(acquireSlot(s.sessions, { sessionId: 'c', deviceId: 'pc' }, 3000, { limit: 2, ttlMs: 60_000 }).ok); // false
