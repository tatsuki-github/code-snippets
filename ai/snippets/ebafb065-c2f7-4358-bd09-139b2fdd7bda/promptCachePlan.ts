/**
 * Claude のプロンプトキャッシュの設計補助（cache_control の置き場所・費用の見積もり・キャッシュを壊す内容の検出）
 *
 * キャッシュは「先頭からの完全一致」。tools → system → messages の順に並べた先頭部分が 1 バイトでも変わると、それ以降は使えない。
 * - planBreakpoints: 区間（ツール定義・システムプロンプト・資料・会話の履歴…）を並び順に渡すと、変わらない区間の終わりに
 *   最大 4 個の cache_control を置く位置を返す。モデルごとの最小トークン数に届かない先頭は置かない（置いても黙って効かない）
 * - estimateCacheCost: 同じ先頭部分を N 回使うときの、キャッシュあり / なしの入力費用（書き込み 1.25 倍＝5 分 / 2 倍＝1 時間、読み取りはモデルごと）
 * - findCacheBusters: システムプロンプトなどに混ざった日時・UUID・リクエスト ID など、毎回変わってキャッシュを壊す内容を見つける
 * - 数値は 2026-11 時点の Anthropic のドキュメントによる。料金・最小トークン数は変わるので、使う前に公式の料金表で確認する。
 *   実際のリクエストは @anthropic-ai/sdk で送り、usage.cache_read_input_tokens で効いているかを確かめる
 */

export interface ModelCacheInfo {
  /** 入力の通常料金（USD / 100 万トークン） */
  inputPerMTok: number;
  /** キャッシュの最小トークン数（これ未満の先頭はキャッシュされない） */
  minTokens: number;
  /** 読み取りの倍率（通常料金に対して） */
  readMultiplier: number;
}

/** 2026-11 時点の値（公式の料金表・prompt caching のページで確認してから使う） */
export const MODEL_CACHE: Record<string, ModelCacheInfo> = {
  'claude-fable-5-2': { inputPerMTok: 8, minTokens: 512, readMultiplier: 0.025 },
  'claude-fable-5-1': { inputPerMTok: 10, minTokens: 512, readMultiplier: 0.025 },
  'claude-opus-5-5': { inputPerMTok: 4, minTokens: 512, readMultiplier: 0.05 },
  'claude-opus-5': { inputPerMTok: 5, minTokens: 512, readMultiplier: 0.1 },
  'claude-sonnet-5-5': { inputPerMTok: 2, minTokens: 512, readMultiplier: 0.05 },
  'claude-sonnet-5': { inputPerMTok: 2, minTokens: 1024, readMultiplier: 0.1 },
  'claude-haiku-5-5': { inputPerMTok: 0.1, minTokens: 512, readMultiplier: 0.1 },
  'claude-opus-4-8': { inputPerMTok: 5, minTokens: 1024, readMultiplier: 0.1 },
  'claude-opus-4-7': { inputPerMTok: 5, minTokens: 2048, readMultiplier: 0.1 },
  'claude-opus-4-6': { inputPerMTok: 5, minTokens: 4096, readMultiplier: 0.1 },
  'claude-sonnet-4-6': { inputPerMTok: 3, minTokens: 1024, readMultiplier: 0.1 },
  'claude-haiku-4-5': { inputPerMTok: 1, minTokens: 4096, readMultiplier: 0.1 },
};

export const MAX_BREAKPOINTS = 4;
export const WRITE_MULTIPLIER = { '5m': 1.25, '1h': 2 } as const;

export interface Segment {
  id: string;
  tokens: number;
  /** リクエストごとに変わる（今回の質問・今日の日付など）。これより後ろにキャッシュは置けない */
  volatile?: boolean;
  /** この区間の後ろが、別のリクエストと共有される切れ目か（例: 共通のシステムプロンプトの後ろ、前回までの会話の後ろ） */
  reuseBoundary?: boolean;
}

export interface BreakpointPlan {
  /** cache_control を付ける区間の id（その区間の最後のブロックに付ける） */
  breakpoints: string[];
  cachedPrefixTokens: number;
  uncachedTokens: number;
  warnings: string[];
}

export function planBreakpoints(segments: Segment[], model: string, { minTokens }: { minTokens?: number } = {}): BreakpointPlan {
  const info = MODEL_CACHE[model];
  const min = minTokens ?? info?.minTokens ?? 1024;
  const warnings: string[] = [];
  if (!info && minTokens === undefined) warnings.push(`モデル ${model} の最小トークン数が不明なので 1024 として計算しました`);
  const total = segments.reduce((n, s) => n + s.tokens, 0);
  const firstVolatile = segments.findIndex((s) => s.volatile);
  const stable = firstVolatile < 0 ? segments : segments.slice(0, firstVolatile);
  if (firstVolatile >= 0 && segments.slice(firstVolatile + 1).some((s) => !s.volatile)) warnings.push(`変わる区間（${segments[firstVolatile]!.id}）の後ろに変わらない区間があります。変わらない区間を前へ移すとキャッシュできます`);
  // 候補: 共有の切れ目と、変わらない部分の最後
  let cum = 0;
  const candidates: { id: string; at: number; priority: number }[] = [];
  stable.forEach((s, i) => {
    cum += s.tokens;
    const last = i === stable.length - 1;
    if (s.reuseBoundary || last) candidates.push({ id: s.id, at: cum, priority: last ? 2 : 1 });
  });
  const eligible = candidates.filter((c) => c.at >= min);
  if (candidates.length && !eligible.length) warnings.push(`変わらない先頭が ${cum} トークンで、${model} の最小 ${min} トークンに届かないためキャッシュされません`);
  // 最後（最も長い先頭）を必ず入れ、残りは先頭からの長さの差が大きい切れ目を優先
  let chosen: typeof eligible = [];
  const lastC = eligible.find((c) => c.priority === 2);
  if (lastC) chosen.push(lastC);
  const others = eligible.filter((c) => c !== lastC).sort((a, b) => b.at - a.at);
  for (const c of others) {
    if (chosen.length >= MAX_BREAKPOINTS) break;
    chosen.push(c);
  }
  if (eligible.length > MAX_BREAKPOINTS) warnings.push(`切れ目が ${eligible.length} 個あるので、${MAX_BREAKPOINTS} 個に絞りました`);
  chosen = chosen.sort((a, b) => a.at - b.at);
  const cachedPrefixTokens = chosen.length ? chosen[chosen.length - 1]!.at : 0;
  return { breakpoints: chosen.map((c) => c.id), cachedPrefixTokens, uncachedTokens: total - cachedPrefixTokens, warnings };
}

export interface CostEstimate {
  withoutCache: number;
  withCache: number;
  savings: number;
  /** キャッシュで得になるのに必要な最小の利用回数（TTL 内） */
  breakEvenRequests: number;
}

/**
 * prefixTokens の先頭を、TTL 内に requests 回使うときの入力費用（USD）。
 * 1 回目は書き込み、2 回目以降は読み取りとして計算する（TTL が切れない前提）
 */
export function estimateCacheCost(model: string, prefixTokens: number, requests: number, { ttl = '5m', info }: { ttl?: '5m' | '1h'; info?: ModelCacheInfo } = {}): CostEstimate {
  const m = info ?? MODEL_CACHE[model];
  if (!m) throw new RangeError(`モデル ${model} の料金が不明です（info で渡してください）`);
  if (!(requests >= 1)) throw new RangeError('requests は 1 以上');
  const unit = (prefixTokens / 1_000_000) * m.inputPerMTok;
  const withoutCache = unit * requests;
  const tooShort = prefixTokens < m.minTokens;
  const withCache = tooShort ? withoutCache : unit * WRITE_MULTIPLIER[ttl] + unit * m.readMultiplier * (requests - 1);
  // 書き込みの割増を、1 回あたりの節約（1 - 読み取り倍率）で取り返す回数
  const breakEvenRequests = tooShort ? Infinity : 1 + Math.ceil((WRITE_MULTIPLIER[ttl] - 1) / (1 - m.readMultiplier));
  const r = (x: number) => Math.round(x * 1e6) / 1e6;
  return { withoutCache: r(withoutCache), withCache: r(withCache), savings: r(withoutCache - withCache), breakEvenRequests };
}

export interface CacheBuster {
  kind: 'datetime' | 'date' | 'uuid' | 'timestamp' | 'random-id';
  match: string;
  index: number;
}

/** キャッシュしたい部分に、毎回変わる値が入っていないかを調べる */
export function findCacheBusters(text: string): CacheBuster[] {
  const rules: [CacheBuster['kind'], RegExp][] = [
    ['datetime', /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?/g],
    ['date', /\d{4}年\d{1,2}月\d{1,2}日(\s*\d{1,2}時\d{1,2}分)?|\b\d{4}\/\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}/g],
    ['uuid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi],
    ['timestamp', /\b1[5-9]\d{8}(\d{3})?\b/g],
    ['random-id', /\b(?:req|request|trace|session|nonce)[-_]?(?:id)?[:=]\s*[A-Za-z0-9_-]{8,}/gi],
  ];
  const out: CacheBuster[] = [];
  const taken: [number, number][] = [];
  for (const [kind, re] of rules) for (const m of text.matchAll(re)) {
    const s = m.index!;
    const e = s + m[0].length;
    if (taken.some(([a, b]) => s < b && e > a)) continue;
    taken.push([s, e]);
    out.push({ kind, match: m[0], index: s });
  }
  return out.sort((a, b) => a.index - b.index);
}
