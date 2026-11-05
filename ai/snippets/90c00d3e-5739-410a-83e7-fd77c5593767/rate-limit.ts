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
