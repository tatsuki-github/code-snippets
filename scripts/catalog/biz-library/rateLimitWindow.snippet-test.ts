import { describe, expect, it } from "vitest";
import {
  rateLimitHeaders,
  slidingWindow,
  tokenBucket,
  type BucketState,
  type WindowState,
} from "./rateLimitWindow";

describe("rateLimitWindow", () => {
  it("トークンバケット: 容量まで通し、尽きたら拒否して待ち時間を返す", () => {
    const cfg = { capacity: 3, refillPerSec: 1 };
    let s: BucketState | undefined;
    for (let i = 0; i < 3; i++) {
      const d = tokenBucket(s, 0, cfg);
      expect(d.allowed).toBe(true);
      s = d.state;
    }
    const denied = tokenBucket(s, 0, cfg);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(1000);
  });
  it("トークンバケット: 時間で補充し、容量を超えて貯まらず、時計の巻き戻しでは補充しない", () => {
    const cfg = { capacity: 2, refillPerSec: 1 };
    const empty: BucketState = { tokens: 0, at: 0 };
    expect(tokenBucket(empty, 500, cfg).allowed).toBe(false);
    expect(tokenBucket(empty, 1000, cfg).allowed).toBe(true);
    expect(tokenBucket(empty, 100_000, cfg).remaining).toBe(1); // 2 まで貯まり、1 使って残り 1
    expect(tokenBucket({ tokens: 0, at: 5000 }, 1000, cfg).allowed).toBe(false);
  });
  it("トークンバケット: コストを指定でき、不正な設定は拒否する", () => {
    expect(
      tokenBucket(undefined, 0, { capacity: 5, refillPerSec: 1 }, 5).allowed,
    ).toBe(true);
    expect(() =>
      tokenBucket(undefined, 0, { capacity: 5, refillPerSec: 1 }, 6),
    ).toThrow(RangeError);
    expect(() =>
      tokenBucket(undefined, 0, { capacity: 0, refillPerSec: 1 }),
    ).toThrow(RangeError);
  });
  it("スライディングウィンドウ: 窓内で上限まで通し、超えたら拒否", () => {
    const cfg = { limit: 3, windowMs: 1000 };
    let s: WindowState | undefined;
    const results: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const d = slidingWindow(s, 100, cfg);
      results.push(d.allowed);
      s = d.state;
    }
    expect(results).toEqual([true, true, true, false, false]);
  });
  it("スライディングウィンドウ: 直前の窓の件数が重なり分だけ効く（窓の境目で一気に倍通さない）", () => {
    const cfg = { limit: 10, windowMs: 1000 };
    const s: WindowState = { windowStart: 0, count: 10, prevCount: 0 };
    // 次の窓の頭: 直前の 10 件がほぼ丸ごと効くので拒否
    expect(slidingWindow(s, 1000, cfg).allowed).toBe(false);
    // 窓の半ば: 直前の 10 件の半分 = 5 が効き、5 件までは通る
    let cur: WindowState | undefined = s;
    let ok = 0;
    for (let i = 0; i < 10; i++) {
      const d = slidingWindow(cur, 1500, cfg);
      if (d.allowed) ok++;
      cur = d.state;
    }
    expect(ok).toBe(5);
  });
  it("スライディングウィンドウ: 2 窓以上空けば直前の件数は 0 になる", () => {
    const d = slidingWindow(
      { windowStart: 0, count: 10, prevCount: 10 },
      5000,
      { limit: 10, windowMs: 1000 },
    );
    expect(d.allowed).toBe(true);
    expect(d.state.prevCount).toBe(0);
  });
  it("ヘッダー: 拒否のときだけ Retry-After（秒に切り上げ）", () => {
    expect(
      rateLimitHeaders(
        { allowed: true, state: null, retryAfterMs: 0, remaining: 4 },
        5,
      ),
    ).toEqual({ "RateLimit-Limit": "5", "RateLimit-Remaining": "4" });
    expect(
      rateLimitHeaders(
        { allowed: false, state: null, retryAfterMs: 1200, remaining: 0 },
        5,
      )["Retry-After"],
    ).toBe("2");
  });
});
