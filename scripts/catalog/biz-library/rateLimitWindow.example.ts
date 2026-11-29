import {
  rateLimitHeaders,
  slidingWindow,
  tokenBucket,
  type BucketState,
  type WindowState,
} from "./rateLimitWindow";

// 1 人あたり 1 分に 100 回（スライディングウィンドウ）。状態は Redis の hash などに保存する。
let w: WindowState | undefined;
const d = slidingWindow(w, Date.now(), { limit: 100, windowMs: 60_000 });
w = d.state;
console.log(d.allowed, rateLimitHeaders(d, 100));

// バーストを 10 回まで許し、毎秒 2 回ずつ回復（トークンバケット）
let b: BucketState | undefined;
const t = tokenBucket(b, Date.now(), { capacity: 10, refillPerSec: 2 });
b = t.state;
console.log(t.allowed, t.remaining);
