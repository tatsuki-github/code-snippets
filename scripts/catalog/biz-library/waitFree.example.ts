import { consume, episodeAccess, fullState, nextTicketAt, refill } from './waitFree';

const rule = { max: 2, intervalMin: 60 }; // 1 時間ごとに 1 枚回復、最大 2 枚
const t0 = Date.parse('2026-11-09T10:00:00+09:00');
let s = fullState(rule, t0);
s = (consume(s, t0, rule) as { ok: true; state: typeof s }).state; // 1 枚使う → 残り 1、回復は t0 から数え始める
console.log(s, new Date(nextTicketAt(s, t0, rule)!).toISOString()); // 次の回復は 1 時間後
console.log(refill(s, t0 + 150 * 60_000, rule)); // 2.5 時間後 → 満タン(2 枚)
const empty = consume(consume(fullState(rule, t0), t0, rule).state, t0, rule).state; // 2 枚とも使う
console.log(consume(empty, t0 + 20 * 60_000, rule)); // { ok: false, waitMs: 40 分 }
const ep = { no: 5, releasedAt: t0, priceCoins: 50 };
console.log(episodeAccess(ep, [], t0, { freeFirst: 3, freeAfterDays: 30 })); // 読めない: 50 コイン、30 日後に無料
console.log(episodeAccess(ep, [{ kind: 'ticket', until: t0 + 48 * 3600_000 }], t0)); // チケットで 48 時間読める
