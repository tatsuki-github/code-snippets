import { nextRun, parseCron } from './cron';

parseCron('*/15 9-18 * * MON-FRI'); // 不正な式は SyntaxError
console.log(nextRun('0 9 * * 1-5', new Date('2026-05-01T12:00:00Z'), { utc: true })); // 次の平日 09:00 (UTC)
console.log(nextRun('30 2 29 2 *', new Date('2026-01-01T00:00:00Z'), { utc: true })); // うるう日 → 2028-02-29T02:30
