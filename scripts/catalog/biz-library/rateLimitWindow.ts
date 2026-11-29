// レート制限の判定ロジック（状態を引数で受け取り、新しい状態を返す純粋関数）。
// トークンバケットとスライディングウィンドウ（カウンタ近似）。保存先（メモリ・Redis・DB）は利用先で選ぶ。自己完結。

export interface Decision<S> {
  allowed: boolean;
  /** 次の状態（拒否のときも更新されうる） */
  state: S;
  /** 拒否のとき、再試行できるまでの目安（ミリ秒）。許可なら 0 */
  retryAfterMs: number;
  /** 残り回数（トークン）。小数は切り捨て */
  remaining: number;
}

// ---- トークンバケット ----
export interface BucketState {
  tokens: number;
  /** 最後に補充した時刻（ミリ秒） */
  at: number;
}
export interface BucketConfig {
  /** 最大のトークン数（バースト許容量） */
  capacity: number;
  /** 1 秒あたりの補充量 */
  refillPerSec: number;
}

export function tokenBucket(
  state: BucketState | undefined,
  now: number,
  cfg: BucketConfig,
  cost = 1,
): Decision<BucketState> {
  if (!(cfg.capacity > 0) || !(cfg.refillPerSec > 0))
    throw new RangeError("capacity と refillPerSec は正の数");
  if (!(cost > 0) || cost > cfg.capacity)
    throw new RangeError("cost は 0 より大きく capacity 以下");
  const prev = state ?? { tokens: cfg.capacity, at: now };
  const elapsed = Math.max(0, now - prev.at); // 時計の巻き戻しは補充なし
  const tokens = Math.min(
    cfg.capacity,
    prev.tokens + (elapsed / 1000) * cfg.refillPerSec,
  );
  if (tokens >= cost) {
    const left = tokens - cost;
    return {
      allowed: true,
      state: { tokens: left, at: now },
      retryAfterMs: 0,
      remaining: Math.floor(left),
    };
  }
  return {
    allowed: false,
    state: { tokens, at: now },
    retryAfterMs: Math.ceil(((cost - tokens) / cfg.refillPerSec) * 1000),
    remaining: Math.floor(tokens),
  };
}

// ---- スライディングウィンドウ（カウンタ近似）----
export interface WindowState {
  /** 現在の固定窓の開始時刻 */
  windowStart: number;
  count: number;
  /** 直前の固定窓の件数 */
  prevCount: number;
}
export interface WindowConfig {
  limit: number;
  windowMs: number;
}

/** 直前の窓の件数を、重なっている割合だけ足して数える近似（Cloudflare 方式）。 */
export function slidingWindow(
  state: WindowState | undefined,
  now: number,
  cfg: WindowConfig,
): Decision<WindowState> {
  if (!Number.isInteger(cfg.limit) || cfg.limit < 1 || !(cfg.windowMs > 0))
    throw new RangeError("limit は 1 以上の整数、windowMs は正の数");
  let s = state ?? {
    windowStart: Math.floor(now / cfg.windowMs) * cfg.windowMs,
    count: 0,
    prevCount: 0,
  };
  const start = Math.floor(now / cfg.windowMs) * cfg.windowMs;
  if (start > s.windowStart) {
    // 1 窓だけ進んだなら今の件数が「直前」、それ以上空いたら直前は 0
    s = {
      windowStart: start,
      prevCount: start - s.windowStart === cfg.windowMs ? s.count : 0,
      count: 0,
    };
  }
  const overlap = 1 - (now - s.windowStart) / cfg.windowMs;
  const used = s.prevCount * overlap + s.count;
  if (used + 1 <= cfg.limit) {
    const next = { ...s, count: s.count + 1 };
    return {
      allowed: true,
      state: next,
      retryAfterMs: 0,
      remaining: Math.max(0, Math.floor(cfg.limit - used - 1)),
    };
  }
  // 窓の終わりまで待てば、直前の窓の重みが減って空く（目安）
  const retry = Math.max(1, s.windowStart + cfg.windowMs - now);
  return { allowed: false, state: s, retryAfterMs: retry, remaining: 0 };
}

/** RateLimit-* / Retry-After ヘッダーの値 */
export function rateLimitHeaders(
  d: Decision<unknown>,
  limit: number,
): Record<string, string> {
  const h: Record<string, string> = {
    "RateLimit-Limit": String(limit),
    "RateLimit-Remaining": String(d.remaining),
  };
  if (!d.allowed)
    h["Retry-After"] = String(Math.max(1, Math.ceil(d.retryAfterMs / 1000)));
  return h;
}
