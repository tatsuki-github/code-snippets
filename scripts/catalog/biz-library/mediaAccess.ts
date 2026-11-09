/**
 * 動画・電子書籍の視聴権利と同時視聴の制限（配信サイトのバックエンド）。
 * - access: 購入（永続）・レンタル（購入から n 日の視聴期間、再生を始めてから m 時間）・見放題プラン（期間＋支払い失敗の猶予）・贈答/無料から、いまの時刻に見られるかを判定。複数あれば 永続 > 再生の時計を動かさない権利（未再生のレンタルは後回し）> 期限が遅いもの を採用
 * - 公開期間（公開前・公開終了）、返金などで失効した権利（revokedAt）は使えない
 * - レンタルは最初の再生で firstPlayAt を記録する必要がある。canPlay が startsRental で記録すべき権利の ID を返す
 * - acquireSlot: 1 アカウントの同時視聴数の上限。端末ごとに 1 枠、心拍（heartbeat）が止まった枠は期限切れで空く。純粋関数（セッションの一覧を受け取り、新しい一覧を返す）
 * 時刻は ISO 8601（タイムゾーン付き）の文字列、枠の時刻はミリ秒。
 */
export type Content = { id: string; /** この作品を含む見放題プラン */ plans?: readonly string[]; publishedAt?: string | null; unpublishedAt?: string | null };
type Base = { id: string; /** 返金・チャージバックなどで失効した時刻 */ revokedAt?: string | null };
export type Grant =
  | (Base & { kind: 'purchase'; contentId: string; at: string })
  | (Base & { kind: 'rental'; contentId: string; at: string; windowDays: number; playHours: number; firstPlayAt?: string | null })
  | (Base & { kind: 'subscription'; plan: string; from: string; until: string; /** 更新の失敗後も見られる日数 */ graceDays?: number })
  | (Base & { kind: 'gift' | 'free'; contentId: string; from: string; until?: string | null });
export type Via = { grantId: string; kind: Grant['kind']; /** この権利で見られる最後の時刻（永続は null） */ until: string | null };
export type Denied = 'no_grant' | 'expired' | 'revoked' | 'not_published' | 'unpublished';
export type Access = { allowed: true; via: Via } | { allowed: false; reason: Denied };

const HOUR = 3_600_000;
const t = (s: string, what = 'time'): number => {
  const ms = /(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? Date.parse(s) : NaN;
  if (Number.isNaN(ms)) throw new RangeError(`invalid ${what} (ISO 8601 with time zone): ${s}`);
  return ms;
};
const iso = (ms: number) => new Date(ms).toISOString();
/** 暦の日数ではなく 24 時間 × n（レンタルの視聴期間はサマータイムのない日本では同じ） */
const days = (n: number) => n * 24 * HOUR;

type Window = { start: number; end: number | null };
/** 権利ごとの有効な時間帯。作品に関係しない権利は null。 */
function windowOf(g: Grant, c: Content): Window | null {
  switch (g.kind) {
    case 'purchase': return g.contentId === c.id ? { start: t(g.at), end: null } : null;
    case 'gift': case 'free': return g.contentId === c.id ? { start: t(g.from), end: g.until ? t(g.until) : null } : null;
    case 'rental': {
      if (g.contentId !== c.id) return null;
      if (!(g.windowDays > 0) || !(g.playHours > 0)) throw new RangeError('windowDays and playHours must be positive');
      const start = t(g.at);
      const windowEnd = start + days(g.windowDays);
      return { start, end: g.firstPlayAt ? Math.min(windowEnd, t(g.firstPlayAt) + g.playHours * HOUR) : windowEnd };
    }
    case 'subscription': return c.plans?.includes(g.plan) ? { start: t(g.from), end: t(g.until) + days(g.graceDays ?? 0) } : null;
  }
}

const RANK: Record<Grant['kind'], number> = { purchase: 0, subscription: 1, gift: 2, free: 3, rental: 4 };
/** 小さいほど優先。永続 → （再生の時計を動かさない権利）→ 期限が遅い → 種類。未再生のレンタルは、ほかで見られるなら使わない（視聴時間を無駄に消費させない）。 */
const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!; return 0; };
const key = (g: Grant, w: Window): [number, number, number, number] => [w.end === null ? 0 : 1, g.kind === 'rental' && !g.firstPlayAt ? 1 : 0, w.end === null ? 0 : -w.end, RANK[g.kind]];


export function access(grants: readonly Grant[], content: Content, atIso: string): Access {
  const at = t(atIso, 'at');
  if (content.publishedAt && at < t(content.publishedAt)) return { allowed: false, reason: 'not_published' };
  if (content.unpublishedAt && at >= t(content.unpublishedAt)) return { allowed: false, reason: 'unpublished' };
  let best: { g: Grant; w: Window } | null = null;
  let sawRevoked = false;
  let sawAny = false;
  for (const g of grants) {
    const w = windowOf(g, content);
    if (!w) continue;
    sawAny = true;
    if (g.revokedAt && at >= t(g.revokedAt)) { sawRevoked = true; continue; }
    if (at < w.start || (w.end !== null && at >= w.end)) continue;
    const better = !best || cmp(key(g, w), key(best.g, best.w)) < 0;
    if (better) best = { g, w };
  }
  if (best) return { allowed: true, via: { grantId: best.g.id, kind: best.g.kind, until: best.w.end === null ? null : iso(best.w.end) } };
  return { allowed: false, reason: sawRevoked ? 'revoked' : sawAny ? 'expired' : 'no_grant' };
}

/** 再生の開始。レンタルで最初の再生なら startsRental に、firstPlayAt を記録すべき権利の ID を返す（via.until は再生を始めた場合の期限）。 */
export function canPlay(grants: readonly Grant[], content: Content, atIso: string): Access & { startsRental?: string } {
  const r = access(grants, content, atIso);
  if (!r.allowed || r.via.kind !== 'rental') return r;
  const g = grants.find((x) => x.id === r.via.grantId);
  if (!g || g.kind !== 'rental' || g.firstPlayAt) return r;
  // 今この再生が始まる前提で期限を返す（再生前の「購入から n 日」ではなく、再生から m 時間と視聴期間の短いほう）
  const started = access([{ ...g, firstPlayAt: atIso }], content, atIso);
  return { ...(started.allowed ? started : r), startsRental: g.id };
}

export type Session = { id: string; deviceId: string; lastBeatAt: number };
export type SlotResult = { ok: true; sessions: Session[]; evicted: Session[] } | { ok: false; reason: 'limit'; active: Session[] };
/**
 * 同時視聴の枠を取る。ttlMs 以上心拍が無い枠は空ける。同じセッション ID は心拍の更新、同じ端末の別セッションは置き換え（再起動直後に自分で枠を塞がない）。
 * 上限に達していたら断る。evictOldest なら最も古い枠を外して取る。
 */
export function acquireSlot(sessions: readonly Session[], req: { sessionId: string; deviceId: string }, nowMs: number, o: { limit: number; ttlMs: number; evictOldest?: boolean }): SlotResult {
  if (!Number.isInteger(o.limit) || o.limit < 1) throw new RangeError('limit must be a positive integer');
  if (!(o.ttlMs > 0)) throw new RangeError('ttlMs must be positive');
  const live = sessions.filter((s) => nowMs - s.lastBeatAt < o.ttlMs);
  const evicted: Session[] = live.filter((s) => s.deviceId === req.deviceId && s.id !== req.sessionId);
  let rest = live.filter((s) => !(s.deviceId === req.deviceId && s.id !== req.sessionId));
  const self = rest.find((s) => s.id === req.sessionId);
  rest = rest.filter((s) => s.id !== req.sessionId);
  if (!self && rest.length >= o.limit) {
    if (!o.evictOldest) return { ok: false, reason: 'limit', active: [...rest].sort((a, b) => a.lastBeatAt - b.lastBeatAt || (a.id < b.id ? -1 : 1)) };
    const sorted = [...rest].sort((a, b) => a.lastBeatAt - b.lastBeatAt || (a.id < b.id ? -1 : 1));
    const drop = sorted.slice(0, rest.length - o.limit + 1);
    rest = rest.filter((s) => !drop.includes(s));
    evicted.push(...drop);
  }
  return { ok: true, sessions: [...rest, { id: req.sessionId, deviceId: req.deviceId, lastBeatAt: nowMs }], evicted };
}
