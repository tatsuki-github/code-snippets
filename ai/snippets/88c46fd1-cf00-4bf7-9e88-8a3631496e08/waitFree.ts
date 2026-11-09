/**
 * 「待てば無料」（電子コミック・ゲームの時間回復チケット）と、話ごとの閲覧権。
 * - refill / consume / nextTicketAt: チケットは一定時間（intervalMin）ごとに 1 枚回復し、上限（max）で止まる。回復の途中経過は使っても失われない
 *     （満タンから 1 枚使った時刻から数え始め、複数枚たまった分は経過した枚数だけ増える。上限に達したら次の消費まで数えない）
 * - episodeAccess: その話を今読めるか。優先順位は 購入済み > チケット・レンタルの有効期間内 > 先行無料（最初の N 話）> 公開から一定日数後の無料開放 > 読めない
 *     読めないときは、有料の話の値段と、いちばん早く無料になる時刻（無料開放）を返す
 * 時刻はミリ秒（UTC）。分・日は整数。状態は素のデータなので DB の行や JSON にそのまま保存できる。
 */
const MIN = 60_000, DAY = 86_400_000;
export type TicketRule = { max: number; intervalMin: number };
export type TicketState = { tickets: number; /** 回復の数え始め（tickets が max 未満のときだけ意味がある）。 */ since: number };
function check(rule: TicketRule) {
  if (!Number.isInteger(rule.max) || rule.max < 1 || rule.max > 1000) throw new RangeError('max must be 1..1000');
  if (!Number.isInteger(rule.intervalMin) || rule.intervalMin < 1 || rule.intervalMin > 525_600) throw new RangeError('intervalMin must be 1..525600');
}
const chk = (s: TicketState, rule: TicketRule) => { if (!Number.isInteger(s.tickets) || s.tickets < 0 || s.tickets > rule.max || !Number.isFinite(s.since)) throw new RangeError('invalid ticket state'); };
export const fullState = (rule: TicketRule, now: number): TicketState => { check(rule); return { tickets: rule.max, since: now }; };

/** 経過した時間の分だけチケットを回復する。数え始めは使った分だけ進める（端数は次へ持ち越す）。時刻が戻っていたら何も変えない。 */
export function refill(s: TicketState, now: number, rule: TicketRule): TicketState {
  check(rule); chk(s, rule);
  if (s.tickets >= rule.max) return { tickets: rule.max, since: now };
  if (now <= s.since) return { ...s };
  const gained = Math.floor((now - s.since) / (rule.intervalMin * MIN));
  const tickets = Math.min(rule.max, s.tickets + gained);
  return tickets >= rule.max ? { tickets, since: now } : { tickets, since: s.since + gained * rule.intervalMin * MIN };
}
export function consume(s: TicketState, now: number, rule: TicketRule, n = 1): { ok: true; state: TicketState } | { ok: false; state: TicketState; waitMs: number } {
  if (!Number.isInteger(n) || n < 1 || n > rule.max) throw new RangeError('n must be 1..max');
  const cur = refill(s, now, rule);
  if (cur.tickets >= n) return { ok: true, state: { tickets: cur.tickets - n, since: cur.tickets === rule.max ? now : cur.since } };
  const need = n - cur.tickets; // あと何枚たまれば足りるか
  return { ok: false, state: cur, waitMs: Math.max(0, cur.since + need * rule.intervalMin * MIN - now) };
}
/** 次に 1 枚回復する時刻（満タンなら null）。 */
export function nextTicketAt(s: TicketState, now: number, rule: TicketRule): number | null {
  const cur = refill(s, now, rule);
  return cur.tickets >= rule.max ? null : cur.since + rule.intervalMin * MIN;
}

export type Episode = { /** 話数（1 始まり）。 */ no: number; releasedAt: number; /** 有料の話の値段（コイン）。0 は最初から無料。 */ priceCoins: number };
export type Unlock = { kind: 'purchase' } | { kind: 'ticket' | 'rental'; until: number };
export type AccessRule = { /** 最初の N 話は無料（先行無料）。 */ freeFirst?: number; /** 公開から何日後に誰でも無料にするか。 */ freeAfterDays?: number };
export type Access = { allowed: boolean; via: 'free' | 'purchase' | 'ticket' | 'rental' | 'free_first' | 'free_after' | null; /** 読めないとき: 値段と、無料になる時刻（無料開放が設定されているとき）。 */ priceCoins?: number; freeAt?: number; /** 有効期間内の閲覧権の期限。 */ until?: number };
export function episodeAccess(ep: Episode, unlocks: readonly Unlock[], now: number, rule: AccessRule = {}): Access {
  if (!Number.isInteger(ep.no) || ep.no < 1 || !Number.isInteger(ep.priceCoins) || ep.priceCoins < 0) throw new RangeError('invalid episode');
  if (rule.freeAfterDays !== undefined && (!Number.isInteger(rule.freeAfterDays) || rule.freeAfterDays < 0)) throw new RangeError('freeAfterDays must be a non-negative integer');
  if (ep.priceCoins === 0) return { allowed: true, via: 'free' };
  if (unlocks.some((u) => u.kind === 'purchase')) return { allowed: true, via: 'purchase' };
  const timed = unlocks.filter((u): u is Extract<Unlock, { until: number }> => u.kind !== 'purchase' && u.until > now).sort((a, b) => b.until - a.until)[0];
  if (timed) return { allowed: true, via: timed.kind, until: timed.until };
  if (rule.freeFirst !== undefined && ep.no <= rule.freeFirst) return { allowed: true, via: 'free_first' };
  const freeAt = rule.freeAfterDays === undefined ? undefined : ep.releasedAt + rule.freeAfterDays * DAY;
  if (freeAt !== undefined && now >= freeAt) return { allowed: true, via: 'free_after' };
  return { allowed: false, via: null, priceCoins: ep.priceCoins, ...(freeAt !== undefined ? { freeAt } : {}) };
}
