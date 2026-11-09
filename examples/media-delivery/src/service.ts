import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { addMonths, toJstDate } from './lib/jpHolidays';
import { access, acquireSlot, canPlay, type Content, type Grant, type Session } from './lib/mediaAccess';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'viewer' };
type Row = Record<string, any>;
const LIMIT = 2;
const TTL_MS = 60_000;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const admin = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者だけが操作できます'); };
  const contentRow = (id: string) => { const r = db.prepare('SELECT * FROM contents WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '作品が見つかりません'); return r; };
  const toContent = (r: Row): Content => ({ id: r.id, plans: JSON.parse(r.plans), publishedAt: r.published_at, unpublishedAt: r.unpublished_at });
  const toGrant = (r: Row): Grant => {
    const base = { id: r.id, revokedAt: r.revoked_at };
    switch (r.kind) {
      case 'purchase': return { ...base, kind: 'purchase', contentId: r.content_id, at: r.at };
      case 'rental': return { ...base, kind: 'rental', contentId: r.content_id, at: r.at, windowDays: r.window_days, playHours: r.play_hours, firstPlayAt: r.first_play_at };
      case 'subscription': return { ...base, kind: 'subscription', plan: r.plan, from: r.from_at, until: r.until_at, graceDays: r.grace_days };
      default: return { ...base, kind: r.kind, contentId: r.content_id, from: r.from_at, until: r.until_at };
    }
  };
  const grantsOf = (userId: number) => (db.prepare('SELECT * FROM grants WHERE user_id = ? ORDER BY created_at, id').all(userId) as Row[]).map(toGrant);
  const iso = () => now().toISOString();

  const createContent = (a: Actor, i: { title: string; kind: 'video' | 'ebook'; plans: string[]; priceYen: number; rentalPriceYen?: number; publishedAt?: string; unpublishedAt?: string }) => write(a, () => {
    admin(a);
    const id = randomUUID();
    db.prepare('INSERT INTO contents (id, title, kind, plans, price_yen, rental_price_yen, published_at, unpublished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, i.title, i.kind, JSON.stringify(i.plans), i.priceYen, i.rentalPriceYen ?? null, i.publishedAt ?? null, i.unpublishedAt ?? null);
    return { id };
  });
  /** 購入・レンタル(決済は外部で済んだものとして権利を付ける)。すでに永続の権利があれば 409。 */
  const buy = (a: Actor, contentId: string, mode: 'buy' | 'rent') => write(a, () => {
    const c = contentRow(contentId);
    if (c.published_at && iso() < new Date(c.published_at).toISOString()) throw new AppError('conflict', '公開前の作品です');
    if (mode === 'rent' && c.rental_price_yen === null) throw new AppError('invalid', 'この作品はレンタルできません');
    const have = access(grantsOf(a.userId), toContent(c), iso());
    if (have.allowed && have.via.until === null) throw new AppError('conflict', 'すでに購入済み(または無期限の権利)です');
    const id = randomUUID();
    db.prepare('INSERT INTO grants (id, user_id, kind, content_id, at, window_days, play_hours, price_yen, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, a.userId, mode === 'buy' ? 'purchase' : 'rental', contentId, iso(), mode === 'rent' ? c.rental_window_days : null, mode === 'rent' ? c.rental_play_hours : null, mode === 'buy' ? c.price_yen : c.rental_price_yen, iso());
    return { grantId: id };
  });
  /** 見放題の開始。期間は 1 か月(日本時間の暦で月末にそろえる)。 */
  const oneMonthAfter = (fromIso: string) => {
    const t = new Date(fromIso);
    const jst = new Date(t.getTime() + 9 * 3600_000).toISOString(); // 2026-11-09T19:00:00.000Z → JST 表記
    return `${addMonths(jst.slice(0, 10), 1)}T${jst.slice(11, 19)}+09:00`;
  };
  const subscribe = (a: Actor, plan: string) => write(a, () => {
    const active = grantsOf(a.userId).find((g) => g.kind === 'subscription' && g.plan === plan && new Date(g.until).getTime() + (g.graceDays ?? 0) * 86_400_000 > now().getTime());
    if (active) throw new AppError('conflict', 'このプランはすでに有効です');
    const id = randomUUID();
    const until = oneMonthAfter(iso());
    db.prepare("INSERT INTO grants (id, user_id, kind, plan, from_at, until_at, created_at) VALUES (?, ?, 'subscription', ?, ?, ?, ?)").run(id, a.userId, plan, iso(), until, iso());
    return { grantId: id, until };
  });
  /** 課金の成功(更新)。expectedUntil が今の期限と違えば 409(同じ課金の通知が 2 回来ても二重に延ばさない)。解約済みは更新しない。 */
  const renew = (a: Actor, grantId: string, expectedUntil: string) => write(a, () => {
    admin(a);
    const r = db.prepare("SELECT * FROM grants WHERE id = ? AND kind = 'subscription'").get(grantId) as Row | undefined;
    if (!r) throw new AppError('not_found', '見放題の権利が見つかりません');
    if (r.cancelled_at) throw new AppError('conflict', '解約済みです');
    if (new Date(r.until_at).getTime() !== new Date(expectedUntil).getTime()) throw new AppError('conflict', '期限が一致しません(すでに更新済みです)', { until: r.until_at });
    const until = oneMonthAfter(r.until_at);
    db.prepare('UPDATE grants SET until_at = ? WHERE id = ?').run(until, grantId);
    return { until };
  });
  const cancel = (a: Actor, grantId: string) => write(a, () => {
    const r = db.prepare("SELECT * FROM grants WHERE id = ? AND kind = 'subscription'").get(grantId) as Row | undefined;
    if (!r || (r.user_id !== a.userId && a.role !== 'admin')) throw new AppError('not_found', '見放題の権利が見つかりません');
    if (!r.cancelled_at) db.prepare('UPDATE grants SET cancelled_at = ? WHERE id = ?').run(iso(), grantId);
    return { until: r.until_at }; // 解約しても期限までは見られる
  });
  const refund = (a: Actor, grantId: string) => write(a, () => {
    admin(a);
    const r = db.prepare('SELECT * FROM grants WHERE id = ?').get(grantId) as Row | undefined;
    if (!r) throw new AppError('not_found', '権利が見つかりません');
    if (r.revoked_at) throw new AppError('conflict', 'すでに返金済みです');
    db.prepare('UPDATE grants SET revoked_at = ? WHERE id = ?').run(iso(), grantId);
    return { revokedAt: iso() };
  });

  const sessionsOf = (userId: number): Session[] => (db.prepare('SELECT id, device_id, last_beat_ms FROM play_sessions WHERE user_id = ?').all(userId) as Row[]).map((s) => ({ id: s.id, deviceId: s.device_id, lastBeatAt: s.last_beat_ms }));
  const saveSessions = (userId: number, contentId: string, list: Session[]) => {
    const keep = new Map(list.map((s) => [s.id, s]));
    for (const s of sessionsOf(userId)) if (!keep.has(s.id)) db.prepare('DELETE FROM play_sessions WHERE id = ?').run(s.id);
    for (const s of list) db.prepare('INSERT INTO play_sessions (id, user_id, device_id, content_id, last_beat_ms) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET last_beat_ms = excluded.last_beat_ms')
      .run(s.id, userId, s.deviceId, contentId, s.lastBeatAt);
  };
  /** 再生の開始(と心拍)。権利を確かめ、レンタルなら初回再生を記録し、同時視聴の枠を取る。 */
  const play = (a: Actor, contentId: string, i: { deviceId: string; sessionId: string }) => write(a, () => {
    const c = contentRow(contentId);
    const grants = grantsOf(a.userId);
    const r = canPlay(grants, toContent(c), iso());
    if (!r.allowed) throw new AppError('forbidden', '視聴できません', { reason: r.reason });
    const slot = acquireSlot(sessionsOf(a.userId), { sessionId: i.sessionId, deviceId: i.deviceId }, now().getTime(), { limit: LIMIT, ttlMs: TTL_MS });
    if (!slot.ok) throw new AppError('conflict', `同時に視聴できるのは ${LIMIT} 台までです`, { active: slot.active.map((s) => s.deviceId) });
    if (r.startsRental) db.prepare('UPDATE grants SET first_play_at = ? WHERE id = ?').run(iso(), r.startsRental);
    saveSessions(a.userId, contentId, slot.sessions);
    return { sessionId: i.sessionId, via: r.via, startedRental: r.startsRental !== undefined };
  });
  const stop = (a: Actor, sessionId: string) => write(a, () => ({ stopped: db.prepare('DELETE FROM play_sessions WHERE id = ? AND user_id = ?').run(sessionId, a.userId).changes })).stopped;
  /** 自分の本棚。いま見られる作品と、その権利の期限。 */
  const library = (a: Actor) => {
    const grants = grantsOf(a.userId);
    const at = iso();
    return (db.prepare('SELECT * FROM contents ORDER BY title').all() as Row[]).flatMap((c) => {
      const r = access(grants, toContent(c), at);
      return r.allowed ? [{ contentId: c.id, title: c.title, kind: r.via.kind, until: r.via.until }] : [];
    });
  };
  return { createContent, buy, subscribe, renew, cancel, refund, play, stop, library, today: () => toJstDate(now()) };
}
