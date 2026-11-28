import { AlertDeduper, fingerprintOf } from './alertDedup';

const d = new AlertDeduper({ resolveAfterMs: 10 * 60_000, renotifyEveryMs: 30 * 60_000, escalateAtCount: 50 });
const fp = fingerprintOf({ service: 'payment', error: 'DB timeout after 30000ms', host: 'web-1' });

console.log(d.receive({ fingerprint: fp, at: 0 }).action); // notify（最初の 1 回だけ通知）
console.log(d.receive({ fingerprint: fp, at: 5_000 }).action); // suppress（数だけ数える）
console.log(d.sweep(20 * 60_000).length); // 10 分来なければ解決
