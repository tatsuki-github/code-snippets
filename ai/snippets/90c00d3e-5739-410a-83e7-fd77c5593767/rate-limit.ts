/**
 * In-memory sliding window rate limiter.
 *
 * NOTE: This is a per-process in-memory store.  In a serverless /
 * multi-instance environment (e.g. Vercel), each cold-start begins with
 * a fresh counter — the limiter therefore guards within a single warm
 * instance rather than across the entire fleet.
 *
 * Upgrade path: replace with Upstash Redis + @upstash/ratelimit for
 * distributed, cross-instance rate limiting without this limitation.
 */

type WindowEntry = {
  count: number;
  resetAt: number;
};

/** Sliding-window store: opaque key → current window state. */
const store = new Map<string, WindowEntry>();

/** Default window: 10 minutes */
const DEFAULT_WINDOW_MS = 10 * 60 * 1000;

/** Default maximum requests per window */
const DEFAULT_MAX = 3;

/** 期限切れエントリーの掃除を始める件数 */
const SWEEP_THRESHOLD = 5_000;
/** どれだけ攻撃されてもメモリが無制限に増えないよう、保持するキー数に上限を設ける（超えたら古い順に削除） */
const HARD_LIMIT = 100_000;

/** 期限切れのエントリーを削除する（checkRateLimit が件数に応じて自動で呼ぶ）。 */
export function sweepExpiredRateLimits(now: number = Date.now()): void {
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}

/** 現在保持しているキー数（監視・テスト用）。 */
export function rateLimitStoreSize(): number {
  return store.size;
}

export type RateLimitResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

/**
 * Checks whether `key` is within the allowed sliding window.
 * Mutates the internal store on each call.
 *
 * @param key       Opaque string identifying the caller, e.g. `"contact:1.2.3.4"`
 * @param windowMs  Sliding window duration in milliseconds (default: 10 min)
 * @param max       Maximum requests allowed per window (default: 3)
 */
export function checkRateLimit(
  key: string,
  { windowMs = DEFAULT_WINDOW_MS, max = DEFAULT_MAX }: { windowMs?: number; max?: number } = {},
): RateLimitResult {
  const now = Date.now();
  if (store.size >= SWEEP_THRESHOLD) sweepExpiredRateLimits(now);
  while (store.size >= HARD_LIMIT) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (entry.count >= max) {
    const retryAfterSeconds = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  entry.count += 1;
  return { allowed: true };
}
