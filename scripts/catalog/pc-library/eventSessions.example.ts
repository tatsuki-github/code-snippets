import { funnel, retention, sessionize, type Event } from './eventSessions';

// EC サイトの行動ログ（GA4 のエクスポートやアクセスログから作る）
const events: Event[] = [
  { userId: 'u1', at: '2026-11-01T10:00:00+09:00', name: 'view_item' },
  { userId: 'u1', at: '2026-11-01T10:05:00+09:00', name: 'add_to_cart' },
  { userId: 'u1', at: '2026-11-01T10:09:00+09:00', name: 'purchase' },
  { userId: 'u1', at: '2026-11-03T21:00:00+09:00', name: 'view_item' },
  { userId: 'u2', at: '2026-11-01T12:00:00+09:00', name: 'view_item' },
  { userId: 'u2', at: '2026-11-01T13:30:00+09:00', name: 'add_to_cart' }, // 30 分以上空いたので別のセッション
];

console.log(sessionize(events).map((s) => [s.sessionId, s.events, Math.round(s.durationMs / 60_000) + '分']));
// [['u1#1', 3, '9分'], ['u2#1', 1, '0分'], ['u2#2', 1, '0分'], ['u1#2', 1, '0分']]

console.log(funnel(events, [{ label: '商品閲覧', match: 'view_item' }, { label: 'カート', match: 'add_to_cart' }, { label: '購入', match: 'purchase' }]));
// 商品閲覧 2 人 → カート 2 人（100%）→ 購入 1 人（50%）

console.log(retention(events, { period: 'day', periods: 4 }));
// [{ cohort: '2026-11-01', users: 2, rates: [1, 0, 0.5, 0] }]（2 日後に 1 人戻った）
