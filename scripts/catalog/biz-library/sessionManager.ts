/**
 * サーバー側セッションの管理（Cookie には推測できない ID だけを置き、内容はサーバーに保存する）
 *
 * - ID は 256 bit の乱数。保存先のキーには ID の SHA-256 を使う（保存先が漏れても、そのまま Cookie に使えない）
 * - 有効期限は 2 本: 無操作の期限（idleMs）と、ログインからの絶対期限（absoluteMs）。どちらかを過ぎたら無効
 * - ログイン・権限の変更時は rotate で ID を作り直す（セッション固定攻撃の対策）。古い ID は graceMs だけ同じ内容を指し、
 *   同時に飛んでいたリクエストが失敗しないようにする
 * - touch は書き込みを間引く（touchIntervalMs より短い間隔では保存しない）
 * - 利用者単位の一覧と一括ログアウト（パスワード変更時・「ほかの端末からログアウト」）
 * - Cookie は __Host- 接頭辞・Secure・HttpOnly・SameSite=Lax・Path=/ で出す
 */

export interface SessionData {
  userId: string;
  createdAt: number;
  lastSeenAt: number;
  /** rotate 後、この時刻までだけ有効（古い ID 用） */
  replacedUntil?: number;
  userAgent?: string;
  data: Record<string, unknown>;
}

export interface SessionStore {
  get(key: string): Promise<SessionData | undefined>;
  set(key: string, value: SessionData, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
  /** 利用者のセッションのキー一覧 */
  listByUser(userId: string): Promise<string[]>;
}

export function memorySessionStore(now: () => number = Date.now): SessionStore {
  const m = new Map<string, { v: SessionData; exp: number }>();
  const live = (k: string) => {
    const e = m.get(k);
    if (e && e.exp <= now()) m.delete(k);
    return m.get(k);
  };
  return {
    async get(k) {
      return live(k)?.v;
    },
    async set(k, v, ttl) {
      m.set(k, { v: structuredClone(v), exp: now() + ttl });
    },
    async delete(k) {
      m.delete(k);
    },
    async listByUser(userId) {
      return [...m.keys()].filter((k) => live(k)?.v.userId === userId);
    },
  };
}

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function keyOf(id: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  return b64url(new Uint8Array(d));
}

export interface SessionOptions {
  store?: SessionStore;
  idleMs?: number;
  absoluteMs?: number;
  graceMs?: number;
  touchIntervalMs?: number;
  cookieName?: string;
  now?: () => number;
}

export function createSessionManager(opts: SessionOptions = {}) {
  const now = opts.now ?? Date.now;
  const store = opts.store ?? memorySessionStore(now);
  const { idleMs = 30 * 60_000, absoluteMs = 12 * 3600_000, graceMs = 30_000, touchIntervalMs = 60_000, cookieName = '__Host-sid' } = opts;
  const ttl = (s: SessionData) => Math.max(1, Math.min(s.lastSeenAt + idleMs, s.createdAt + absoluteMs, s.replacedUntil ?? Infinity) - now());
  const valid = (s: SessionData | undefined): s is SessionData => {
    const t = now();
    return !!s && t - s.lastSeenAt < idleMs && t - s.createdAt < absoluteMs && (s.replacedUntil === undefined || t < s.replacedUntil);
  };

  const create = async (userId: string, data: Record<string, unknown> = {}, userAgent?: string, createdAt = now()) => {
    const id = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const s: SessionData = { userId, createdAt, lastSeenAt: now(), data, ...(userAgent ? { userAgent: userAgent.slice(0, 200) } : {}) };
    await store.set(await keyOf(id), s, ttl(s));
    return { id, session: s };
  };

  return {
    cookieName,
    /** ログイン成功時に作る */
    create: (userId: string, data?: Record<string, unknown>, userAgent?: string) => create(userId, data, userAgent),
    /** Cookie の ID からセッションを読む。期限切れなら消して null */
    async read(id: string | null | undefined): Promise<SessionData | null> {
      if (!id || !/^[A-Za-z0-9_-]{43}$/.test(id)) return null;
      const key = await keyOf(id);
      const s = await store.get(key);
      if (!valid(s)) {
        if (s) await store.delete(key);
        return null;
      }
      return s;
    },
    /** 操作のたびに呼ぶ。最後の保存から touchIntervalMs 以上たっていれば無操作の期限を延ばす */
    async touch(id: string, s: SessionData): Promise<void> {
      if (now() - s.lastSeenAt < touchIntervalMs || s.replacedUntil !== undefined) return;
      const next = { ...s, lastSeenAt: now() };
      await store.set(await keyOf(id), next, ttl(next));
    },
    /** ID を作り直す（ログイン直後・権限の変更時）。絶対期限は元のログイン時刻のまま */
    async rotate(id: string, patch: Record<string, unknown> = {}): Promise<{ id: string; session: SessionData } | null> {
      const key = await keyOf(id);
      const s = await store.get(key);
      if (!valid(s)) return null;
      const fresh = await create(s.userId, { ...s.data, ...patch }, s.userAgent, s.createdAt);
      const old = { ...s, replacedUntil: now() + graceMs };
      await store.set(key, old, ttl(old));
      return fresh;
    },
    async destroy(id: string): Promise<void> {
      await store.delete(await keyOf(id));
    },
    /** 利用者のセッションをすべて消す（keepId を渡すと、今の端末だけ残す） */
    async destroyAllForUser(userId: string, keepId?: string): Promise<number> {
      const keep = keepId ? await keyOf(keepId) : null;
      const keys = (await store.listByUser(userId)).filter((k) => k !== keep);
      await Promise.all(keys.map((k) => store.delete(k)));
      return keys.length;
    },
    /** Set-Cookie の値 */
    cookie(id: string, session: SessionData): string {
      const maxAge = Math.floor((session.createdAt + absoluteMs - now()) / 1000);
      return `${cookieName}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, maxAge)}`;
    },
    clearCookie: () => `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    /** Cookie ヘッダーから ID を取り出す */
    idFromCookieHeader(header: string | null): string | null {
      for (const part of (header ?? '').split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === cookieName) return v.join('=') || null;
      }
      return null;
    },
  };
}
