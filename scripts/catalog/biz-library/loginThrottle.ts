/**
 * ログイン試行の制限（総当たり・パスワードリスト攻撃への対策）
 *
 * - アカウント単位: 失敗が続くと待ち時間を 1, 2, 4, 8… 秒と倍にし（上限 maxDelayMs）、lockAfter 回でロック（lockMs）。
 *   完全なロックは嫌がらせ（他人のアカウントを使えなくする攻撃）に使われるので、既定はロックせず待ち時間だけ（lockAfter: Infinity）
 * - IP 単位: 短時間に多数のアカウントへ失敗する IP（パスワードスプレー）を、アカウントとは別の上限で止める
 * - 成功したらアカウント単位の失敗を消す（IP 単位は消さない: 攻撃者が自分のアカウントでの成功で数を戻せないように）
 * - 判定の結果は「ログインできません」と同じ文言で返し、アカウントの有無を区別させない（retryAfterMs だけ返す）
 * - 記録の保存先は Store を差し替えられる（既定はメモリ。複数台構成では Redis / DB）
 */

export interface AttemptRecord {
  failures: number;
  /** 最後の失敗の時刻 */
  lastFailureAt: number;
  lockedUntil?: number;
}

export interface ThrottleStore {
  get(key: string): Promise<AttemptRecord | undefined> | AttemptRecord | undefined;
  set(key: string, value: AttemptRecord, ttlMs: number): Promise<void> | void;
  delete(key: string): Promise<void> | void;
}

export function memoryThrottleStore(now: () => number = Date.now, maxKeys = 100_000): ThrottleStore {
  const m = new Map<string, { v: AttemptRecord; exp: number }>();
  return {
    get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (e.exp <= now()) {
        m.delete(k);
        return undefined;
      }
      return e.v;
    },
    set(k, v, ttl) {
      m.delete(k);
      m.set(k, { v, exp: now() + ttl });
      while (m.size > maxKeys) m.delete(m.keys().next().value as string);
    },
    delete(k) {
      m.delete(k);
    },
  };
}

export interface ThrottleOptions {
  store?: ThrottleStore;
  /** この回数までは待ち時間なし */
  freeAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** この回数の失敗でロック（既定はロックしない） */
  lockAfter?: number;
  lockMs?: number;
  /** 失敗の記録を忘れるまでの時間（最後の失敗から） */
  resetAfterMs?: number;
  /** IP ごとの失敗の上限（ipWindowMs の間） */
  ipMaxFailures?: number;
  ipWindowMs?: number;
  now?: () => number;
}

export type ThrottleDecision = { allowed: true } | { allowed: false; retryAfterMs: number; reason: 'account_delay' | 'account_locked' | 'ip_limited' };

/** メールアドレスの表記ゆれ（大文字・前後の空白）で別アカウント扱いにならないようにする */
export const normalizeLogin = (login: string) => login.trim().toLowerCase().normalize('NFKC');

export function createLoginThrottle(opts: ThrottleOptions = {}) {
  const now = opts.now ?? Date.now;
  const store = opts.store ?? memoryThrottleStore(now);
  const { freeAttempts = 3, baseDelayMs = 1000, maxDelayMs = 15 * 60_000, lockAfter = Infinity, lockMs = 30 * 60_000, resetAfterMs = 24 * 3600_000, ipMaxFailures = 100, ipWindowMs = 15 * 60_000 } = opts;

  const delayFor = (failures: number) => (failures <= freeAttempts ? 0 : Math.min(maxDelayMs, baseDelayMs * 2 ** (failures - freeAttempts - 1)));
  const accountKey = (login: string) => `acct:${normalizeLogin(login)}`;
  const ipKey = (ip: string) => `ip:${ip}`;

  return {
    /** パスワードを確認する前に呼ぶ。allowed: false なら確認せずに 429 を返す */
    async check(login: string, ip: string): Promise<ThrottleDecision> {
      const t = now();
      const ipRec = await store.get(ipKey(ip));
      if (ipRec && ipRec.failures >= ipMaxFailures && t - ipRec.lastFailureAt < ipWindowMs) return { allowed: false, retryAfterMs: ipWindowMs - (t - ipRec.lastFailureAt), reason: 'ip_limited' };
      const rec = await store.get(accountKey(login));
      if (!rec) return { allowed: true };
      if (rec.lockedUntil && rec.lockedUntil > t) return { allowed: false, retryAfterMs: rec.lockedUntil - t, reason: 'account_locked' };
      const wait = rec.lastFailureAt + delayFor(rec.failures) - t;
      return wait > 0 ? { allowed: false, retryAfterMs: wait, reason: 'account_delay' } : { allowed: true };
    },
    /** パスワードが違ったときに呼ぶ（存在しないアカウントでも呼ぶ） */
    async fail(login: string, ip: string): Promise<void> {
      const t = now();
      const prev = await store.get(accountKey(login));
      const failures = (prev && t - prev.lastFailureAt < resetAfterMs ? prev.failures : 0) + 1;
      const rec: AttemptRecord = { failures, lastFailureAt: t, ...(failures >= lockAfter ? { lockedUntil: t + lockMs } : {}) };
      await store.set(accountKey(login), rec, Math.max(resetAfterMs, lockMs));
      const prevIp = await store.get(ipKey(ip));
      const ipFailures = (prevIp && t - prevIp.lastFailureAt < ipWindowMs ? prevIp.failures : 0) + 1;
      await store.set(ipKey(ip), { failures: ipFailures, lastFailureAt: t }, ipWindowMs);
    },
    /** ログインに成功したときに呼ぶ（アカウントの失敗だけ消す） */
    async succeed(login: string): Promise<void> {
      await store.delete(accountKey(login));
    },
    /** 管理者がロックを解除する */
    async unlock(login: string): Promise<void> {
      await store.delete(accountKey(login));
    },
  };
}
