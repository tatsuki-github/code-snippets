import { PresenceTracker } from './presenceTracker';

// 30 秒ごとにハートビート。75 秒途絶えたらオフライン、5 分操作がなければ離席
const presence = new PresenceTracker({ awayAfterMs: 5 * 60_000, offlineAfterMs: 75_000 });
console.log(presence.heartbeat('user-1', 0)); // { from: 'offline', to: 'online' }
console.log(presence.sweep(80_000)); // 通信が途絶えたので user-1 は offline のイベント
console.log(presence.list(80_000, 'online').map((x) => x.id)); // []
