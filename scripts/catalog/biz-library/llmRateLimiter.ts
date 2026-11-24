/**
 * LLM API の流量制御（1 分あたりのリクエスト数・入力トークン数・出力トークン数）
 *
 * SDK の自動再試行は 429 を受けてからの対処。大量の並列処理（一括要約・評価・取り込み）では、先にこちらで流量を抑えると
 * 429 と再試行の待ち時間が減る。
 * - トークンバケット（1 分の上限が毎ミリ秒少しずつ戻る）を requests / inputTokens / outputTokens の 3 つ持つ
 * - acquire で見積もり（入力トークン・出力の見込み）を予約して、足りなければ待つ。順番は到着順（大きな依頼が飢えない）
 * - 終わったら settle で実際の usage を渡し、見積もりとの差を戻す（多く使った分は差し引く）
 * - 応答ヘッダー（anthropic-ratelimit-{requests,input-tokens,output-tokens}-{limit,remaining,reset}）で残量を合わせ、
 *   429 の retry-after の間は全体を止める。ヘッダー名は 2026-11 時点のドキュメントによる（使う前に Rate limits のページで確認）
 * - 実際の API 呼び出しは @anthropic-ai/sdk で行い、そのレスポンスのヘッダーを渡す（SDK の withResponse() などで取得）
 */

export interface RateLimits {
  requestsPerMinute: number;
  inputTokensPerMinute: number;
  outputTokensPerMinute: number;
}

export interface Reservation {
  inputTokens: number;
  outputTokens: number;
}

export interface Ticket {
  /** 実際の使用量で精算する（使わなかった分を戻す） */
  settle(actual: Partial<Reservation>): void;
  /** 失敗して呼び出さなかった場合（リクエスト枠も戻す） */
  cancel(): void;
  waitedMs: number;
}

type Kind = 'requests' | 'inputTokens' | 'outputTokens';

interface Bucket {
  capacity: number;
  level: number;
  /** 1 ミリ秒あたりの回復量 */
  rate: number;
}

export function createLlmRateLimiter(limits: RateLimits, { now = Date.now, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) }: { now?: () => number; sleep?: (ms: number) => Promise<void> } = {}) {
  const mk = (perMinute: number): Bucket => {
    if (!(perMinute > 0)) throw new RangeError('上限は 0 より大きい値');
    return { capacity: perMinute, level: perMinute, rate: perMinute / 60_000 };
  };
  const buckets: Record<Kind, Bucket> = { requests: mk(limits.requestsPerMinute), inputTokens: mk(limits.inputTokensPerMinute), outputTokens: mk(limits.outputTokensPerMinute) };
  let last = now();
  let pausedUntil = 0;
  let queue: Promise<void> = Promise.resolve();

  const refill = () => {
    const t = now();
    const dt = Math.max(0, t - last);
    last = t;
    for (const b of Object.values(buckets)) b.level = Math.min(b.capacity, b.level + dt * b.rate);
  };

  /** 必要な量がたまるまでの待ち時間（ms） */
  const waitFor = (need: Record<Kind, number>) => {
    refill();
    let wait = Math.max(0, pausedUntil - now());
    for (const k of Object.keys(buckets) as Kind[]) {
      const b = buckets[k];
      const n = Math.min(need[k], b.capacity); // 上限より大きい依頼は、満タンになるまで待って通す
      if (b.level < n) wait = Math.max(wait, Math.ceil((n - b.level) / b.rate));
    }
    return wait;
  };

  return {
    /** 見積もりの分を予約する。順番待ちは到着順 */
    async acquire(estimate: Reservation): Promise<Ticket> {
      const need: Record<Kind, number> = { requests: 1, inputTokens: Math.max(0, estimate.inputTokens), outputTokens: Math.max(0, estimate.outputTokens) };
      const started = now();
      let release!: () => void;
      const mine = new Promise<void>((r) => (release = r));
      const prev = queue;
      queue = prev.then(() => mine);
      await prev;
      try {
        for (;;) {
          const w = waitFor(need);
          if (w <= 0) break;
          await sleep(w);
        }
        for (const k of Object.keys(buckets) as Kind[]) buckets[k].level -= Math.min(need[k], buckets[k].capacity);
      } finally {
        release();
      }
      let done = false;
      return {
        waitedMs: now() - started,
        settle(actual) {
          if (done) return;
          done = true;
          refill();
          for (const k of ['inputTokens', 'outputTokens'] as const) {
            if (actual[k] === undefined) continue;
            const diff = need[k] - actual[k]!; // 正なら戻す、負なら追加で差し引く
            buckets[k].level = Math.min(buckets[k].capacity, buckets[k].level + diff);
          }
        },
        cancel() {
          if (done) return;
          done = true;
          refill();
          for (const k of Object.keys(buckets) as Kind[]) buckets[k].level = Math.min(buckets[k].capacity, buckets[k].level + need[k]);
        },
      };
    },

    /** 応答ヘッダーで残量と上限を合わせる（サーバーの値のほうが少なければ下げる） */
    updateFromHeaders(headers: { get(name: string): string | null }) {
      refill();
      const map: [string, Kind][] = [['requests', 'requests'], ['input-tokens', 'inputTokens'], ['output-tokens', 'outputTokens']];
      for (const [h, k] of map) {
        const limit = Number(headers.get(`anthropic-ratelimit-${h}-limit`));
        const remaining = headers.get(`anthropic-ratelimit-${h}-remaining`);
        if (limit > 0 && limit !== buckets[k].capacity) {
          buckets[k].capacity = limit;
          buckets[k].rate = limit / 60_000;
          buckets[k].level = Math.min(buckets[k].level, limit);
        }
        if (remaining !== null && Number.isFinite(Number(remaining))) buckets[k].level = Math.min(buckets[k].level, Number(remaining));
      }
      const retryAfter = headers.get('retry-after');
      if (retryAfter !== null) this.pause(Number(retryAfter) * 1000);
    },

    /** 429 などで、全体を ms だけ止める */
    pause(ms: number) {
      if (Number.isFinite(ms) && ms > 0) pausedUntil = Math.max(pausedUntil, now() + ms);
    },

    snapshot() {
      refill();
      return Object.fromEntries((Object.keys(buckets) as Kind[]).map((k) => [k, { level: Math.floor(buckets[k].level), capacity: buckets[k].capacity }])) as Record<Kind, { level: number; capacity: number }>;
    },
  };
}
