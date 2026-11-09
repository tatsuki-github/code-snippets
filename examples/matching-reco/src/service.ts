import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { rank, scoreOneWay, type Attrs, type Candidate, type Pref } from './lib/matchScore';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'member' };
type Row = Record<string, any>;
export const DAILY_LIKE_LIMIT = 20; export const PASS_DAYS = 30; export const MAX_PER_AREA = 3;
const startOfJstDay = (ms: number) => Math.floor((ms + 9 * 3600_000) / 86_400_000) * 86_400_000 - 9 * 3600_000;
/** 応答に出してよい属性(プロフィールの公開項目)。それ以外は返さない */
export const PUBLIC_FIELDS = ['age', 'area', 'interests', 'occupation'];

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const profile = (id: number) => db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(id) as Row | undefined;
  const touch = (userId: number) => db.prepare('UPDATE profiles SET last_active_at = ? WHERE user_id = ?').run(now().getTime(), userId);
  const blockedEither = (a: number, b: number) => db.prepare('SELECT 1 FROM blocks WHERE (blocker = ? AND blocked = ?) OR (blocker = ? AND blocked = ?)').get(a, b, b, a) !== undefined;
  const pair = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);
  const publicAttrs = (attrs: Attrs) => Object.fromEntries(Object.entries(attrs).filter(([k]) => PUBLIC_FIELDS.includes(k)));

  /** 自分のプロフィールの登録・更新。希望条件の書き方の誤りは 422 */
  const setProfile = (a: Actor, i: { displayName: string; attrs: Attrs; prefs: Pref[]; visible?: boolean }) => write(a, () => {
    try { scoreOneWay(i.prefs, {}); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; }
    db.prepare('INSERT INTO profiles (user_id, display_name, attrs_json, prefs_json, visible, last_active_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name, attrs_json = excluded.attrs_json, prefs_json = excluded.prefs_json, visible = excluded.visible, last_active_at = excluded.last_active_at')
      .run(a.userId, i.displayName, JSON.stringify(i.attrs), JSON.stringify(i.prefs), i.visible === false ? 0 : 1, now().getTime());
    return { userId: a.userId };
  });
  /** おすすめ: 自分の希望と相手の希望の両方に合う順。ブロックの相手・既に評価した相手・成立済みの相手・非公開の人は出さない。地域が偏らないよう 1 地域は 3 人まで */
  const recommendations = (a: Actor, limit = 10) => write(a, () => {
    const me = profile(a.userId); if (!me) throw new AppError('conflict', '先にプロフィールを登録してください');
    touch(a.userId); const t = now().getTime();
    const hide = new Set<string>();
    for (const r of db.prepare('SELECT blocked AS u FROM blocks WHERE blocker = ? UNION SELECT blocker FROM blocks WHERE blocked = ? UNION SELECT to_user FROM likes WHERE from_user = ? UNION SELECT to_user FROM passes WHERE from_user = ? AND until_ms > ? UNION SELECT user_b FROM matches WHERE user_a = ? UNION SELECT user_a FROM matches WHERE user_b = ?').all(a.userId, a.userId, a.userId, a.userId, t, a.userId, a.userId) as Row[]) hide.add(String(r.u));
    const cands: Candidate[] = (db.prepare('SELECT * FROM profiles WHERE visible = 1 AND user_id != ?').all(a.userId) as Row[]).map((r) => ({ id: String(r.user_id), attrs: JSON.parse(r.attrs_json), prefs: JSON.parse(r.prefs_json), lastActiveAt: r.last_active_at }));
    const names = new Map((db.prepare('SELECT user_id, display_name FROM profiles').all() as Row[]).map((r) => [String(r.user_id), r.display_name as string]));
    const ranked = rank({ prefs: JSON.parse(me.prefs_json), attrs: JSON.parse(me.attrs_json) }, cands, { now: t, exclude: hide, limit, diversity: { field: 'area', maxPerValue: MAX_PER_AREA } });
    const attrOf = new Map(cands.map((c) => [c.id, c.attrs]));
    return ranked.map((r) => ({ userId: Number(r.id), displayName: names.get(r.id), score: r.score, matched: r.mine.matched, missed: r.mine.missed, ...(r.demoted ? { demoted: true } : {}), profile: publicAttrs(attrOf.get(r.id)!) }));
  });
  /** いいね。相手がすでに自分にいいねしていればマッチ成立。ブロック・非公開・存在しない相手は 404(存在を知らせない)。1 日 20 件まで */
  const like = (a: Actor, toUserId: number) => write(a, () => {
    const target = profile(toUserId);
    if (!profile(a.userId)) throw new AppError('conflict', '先にプロフィールを登録してください');
    if (toUserId === a.userId || !target || !target.visible || blockedEither(a.userId, toUserId)) throw new AppError('not_found', '相手が見つかりません');
    const t = now().getTime();
    if (db.prepare('SELECT 1 FROM likes WHERE from_user = ? AND to_user = ?').get(a.userId, toUserId)) throw new AppError('conflict', 'すでにいいねしています');
    const today = (db.prepare('SELECT COUNT(*) AS n FROM likes WHERE from_user = ? AND at_ms >= ?').get(a.userId, startOfJstDay(t)) as Row).n as number;
    if (today >= DAILY_LIKE_LIMIT) throw new AppError('conflict', `1 日のいいねは ${DAILY_LIKE_LIMIT} 件までです`);
    db.prepare('INSERT INTO likes (from_user, to_user, at_ms) VALUES (?, ?, ?)').run(a.userId, toUserId, t); touch(a.userId);
    const mutual = db.prepare('SELECT 1 FROM likes WHERE from_user = ? AND to_user = ?').get(toUserId, a.userId) !== undefined;
    if (mutual) { const [x, y] = pair(a.userId, toUserId); db.prepare('INSERT OR IGNORE INTO matches (user_a, user_b, at_ms) VALUES (?, ?, ?)').run(x, y, t); }
    return { matched: mutual };
  });
  const pass = (a: Actor, toUserId: number) => write(a, () => { db.prepare('INSERT INTO passes (from_user, to_user, until_ms) VALUES (?, ?, ?) ON CONFLICT (from_user, to_user) DO UPDATE SET until_ms = excluded.until_ms').run(a.userId, toUserId, now().getTime() + PASS_DAYS * 86_400_000); return { hiddenDays: PASS_DAYS }; });
  /** ブロック: 双方の候補から消え、いいね・マッチも解消する */
  const block = (a: Actor, userId: number) => write(a, () => {
    if (userId === a.userId) throw new AppError('invalid', '自分はブロックできません');
    db.prepare('INSERT OR IGNORE INTO blocks (blocker, blocked, at_ms) VALUES (?, ?, ?)').run(a.userId, userId, now().getTime());
    const [x, y] = pair(a.userId, userId); db.prepare('DELETE FROM matches WHERE user_a = ? AND user_b = ?').run(x, y);
    db.prepare('DELETE FROM likes WHERE (from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?)').run(a.userId, userId, userId, a.userId);
    return { blocked: userId };
  });
  const matches = (a: Actor) => (db.prepare('SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS other, at_ms FROM matches WHERE user_a = ? OR user_b = ? ORDER BY at_ms DESC').all(a.userId, a.userId, a.userId) as Row[])
    .map((r) => ({ userId: r.other, displayName: profile(r.other)?.display_name, matchedAt: new Date(r.at_ms).toISOString() }));
  return { setProfile, recommendations, like, pass, block, matches };
}
