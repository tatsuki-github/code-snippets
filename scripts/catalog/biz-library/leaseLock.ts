/**
 * 分散ロック（期限つきリース + フェンシングトークン）。二重実行を避けたい定期ジョブ・リーダー選出・在庫引当などに。
 * 保存先は LockStore を実装して差し替える（Redis / DB / KV）。メモリ版と、Redis 用の Lua スクリプトを同梱。
 * 期限切れのあとに古い持ち主が書き込む事故は、token（単調増加）を下流で比較して防ぐ（isStaleToken）。
 */
export type Lease = { key: string; owner: string; token: number; expiresAt: number };
export interface LockStore {
  /** 原子的に: 未保有または期限切れなら新しい token で保有して返す。他者が保有中なら null */
  acquire(key: string, owner: string, ttlMs: number, now: number): Lease | null;
  /** 原子的に: owner と token が一致し期限内なら期限を延ばす。それ以外は null */
  renew(key: string, owner: string, token: number, ttlMs: number, now: number): Lease | null;
  /** 原子的に: owner と token が一致するときだけ解放する */
  release(key: string, owner: string, token: number): boolean;
}
export class LockBusyError extends Error {
  constructor(readonly key: string) {
    super(`ロックを取得できませんでした: ${key}`);
  }
}
export class LockLostError extends Error {
  constructor(readonly key: string) {
    super(`ロックの期限が切れたか、他の持ち主に移りました: ${key}`);
  }
}

export class MemoryLockStore implements LockStore {
  private readonly held = new Map<string, Lease>();
  private readonly counters = new Map<string, number>();
  acquire(key: string, owner: string, ttlMs: number, now: number): Lease | null {
    const cur = this.held.get(key);
    if (cur && cur.expiresAt > now) return null;
    const token = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, token);
    const lease = { key, owner, token, expiresAt: now + ttlMs };
    this.held.set(key, lease);
    return lease;
  }
  renew(key: string, owner: string, token: number, ttlMs: number, now: number): Lease | null {
    const cur = this.held.get(key);
    if (!cur || cur.owner !== owner || cur.token !== token || cur.expiresAt <= now) return null;
    const lease = { ...cur, expiresAt: now + ttlMs };
    this.held.set(key, lease);
    return lease;
  }
  release(key: string, owner: string, token: number): boolean {
    const cur = this.held.get(key);
    if (!cur || cur.owner !== owner || cur.token !== token) return false;
    this.held.delete(key);
    return true;
  }
}

function checkTtl(ttlMs: number) {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new RangeError('ttlMs は正の数にしてください');
}
/** 取得を試す。取れなければ null（待たない） */
export function tryLock(store: LockStore, key: string, owner: string, ttlMs: number, now = Date.now()): Lease | null {
  checkTtl(ttlMs);
  return store.acquire(key, owner, ttlMs, now);
}

/**
 * ロックを取って fn を実行し、最後に必ず解放する。取れなければ LockBusyError。
 * fn には lease と assertHeld（期限が切れていれば LockLostError を投げる）を渡す。長い処理の途中で呼ぶ。
 */
export async function withLock<T>(
  store: LockStore,
  key: string,
  owner: string,
  ttlMs: number,
  fn: (ctx: { lease: Lease; assertHeld: () => void; renew: () => Lease }) => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  const first = tryLock(store, key, owner, ttlMs, now());
  if (!first) throw new LockBusyError(key);
  let lease = first;
  const ctx = {
    get lease() {
      return lease;
    },
    assertHeld() {
      if (lease.expiresAt <= now()) throw new LockLostError(key);
    },
    renew() {
      const next = store.renew(key, owner, lease.token, ttlMs, now());
      if (!next) throw new LockLostError(key);
      return (lease = next);
    },
  };
  try {
    return await fn(ctx);
  } finally {
    store.release(key, owner, first.token); // 期限切れで他者に移っていれば false になるだけ（他者のロックは消さない）
  }
}

/** 下流（DB・ストレージ）での書き込み前の確認。今までに見た最大の token より小さければ古い持ち主の書き込み */
export const isStaleToken = (lastSeenToken: number, token: number) => token < lastSeenToken;

/**
 * Redis で LockStore を実装するときの Lua（EVAL）。KEYS[1]=ロックのキー、KEYS[2]=token の採番キー。
 * acquire: ARGV = [owner, ttlMs] → {token} か 0。renew / release: ARGV = [owner, token, (ttlMs)]
 */
export const REDIS_LUA = {
  acquire: `if redis.call('exists', KEYS[1]) == 1 then return 0 end
local token = redis.call('incr', KEYS[2])
redis.call('hset', KEYS[1], 'owner', ARGV[1], 'token', token)
redis.call('pexpire', KEYS[1], ARGV[2])
return token`,
  renew: `if redis.call('hget', KEYS[1], 'owner') == ARGV[1] and redis.call('hget', KEYS[1], 'token') == ARGV[2] then
  redis.call('pexpire', KEYS[1], ARGV[3]) return 1 end
return 0`,
  release: `if redis.call('hget', KEYS[1], 'owner') == ARGV[1] and redis.call('hget', KEYS[1], 'token') == ARGV[2] then
  return redis.call('del', KEYS[1]) end
return 0`,
} as const;
