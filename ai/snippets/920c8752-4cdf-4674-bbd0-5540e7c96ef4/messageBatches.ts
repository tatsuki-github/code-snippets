/**
 * Claude の Message Batches API（非同期で 50% の料金）を使うときの前後の処理
 *
 * API の呼び出し自体は @anthropic-ai/sdk の client.messages.batches.create / retrieve / results で行う。この部品は:
 * - buildBatches: 処理したい項目から { custom_id, params } の依頼を作り、custom_id の形式（英数字・_・- の 1〜64 文字）と
 *   重複を確かめ、1 バッチの上限（10 万件・256 MB）に収まるように分ける。項目の ID が形式に合わなければ安全な ID に置き換え、対応表を返す
 * - collectResults: 結果（順不同で届く）を custom_id で元の項目に戻し、succeeded / errored / canceled / expired に分け、
 *   使用量の合計を出す。結果が届かなかった項目も見つける
 * - retryPlan: errored のうち再試行してよいもの（過負荷・サーバーエラーなど）と、expired / canceled / 結果なしを、次のバッチの依頼にする。
 *   invalid_request_error（依頼の誤り）は直さない限り同じ結果になるので再試行しない
 * - 上限・形式は 2026-11 時点のドキュメントによる。バッチでは stream・speed・fallbacks・max_tokens: 0 は使えない
 */

export const MAX_REQUESTS_PER_BATCH = 100_000;
export const MAX_BATCH_BYTES = 256 * 1024 * 1024;
const CUSTOM_ID = /^[a-zA-Z0-9_-]{1,64}$/;

export interface BatchRequest<P = Record<string, unknown>> {
  custom_id: string;
  params: P;
}

export interface BuildResult<P> {
  batches: BatchRequest<P>[][];
  /** custom_id → 元の項目の ID（置き換えたときだけ違う） */
  idMap: Record<string, string>;
}

const FORBIDDEN_PARAMS = ['stream', 'speed', 'fallbacks'] as const;

/** 項目の ID を custom_id に使える形にする（使えなければハッシュで短くする） */
export function toCustomId(id: string): string {
  if (CUSTOM_ID.test(id)) return id;
  const safe = id.normalize('NFKC').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
  let h = 0x811c9dc5;
  for (const ch of id) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${safe || 'item'}-${h.toString(36)}`.slice(0, 64);
}

export function buildBatches<T, P extends Record<string, unknown>>(items: T[], { id, params, maxRequests = MAX_REQUESTS_PER_BATCH, maxBytes = MAX_BATCH_BYTES }: { id: (item: T) => string; params: (item: T) => P; maxRequests?: number; maxBytes?: number }): BuildResult<P> {
  const idMap: Record<string, string> = {};
  const batches: BatchRequest<P>[][] = [];
  let cur: BatchRequest<P>[] = [];
  let bytes = 2; // [ ]
  const enc = new TextEncoder();
  for (const item of items) {
    const original = id(item);
    const custom_id = toCustomId(original);
    if (custom_id in idMap) throw new RangeError(`custom_id が重複しています: ${custom_id}（元の ID: ${idMap[custom_id]} と ${original}）`);
    idMap[custom_id] = original;
    const p = params(item);
    for (const k of FORBIDDEN_PARAMS) if (k in p) throw new RangeError(`バッチでは ${k} を指定できません（${original}）`);
    if ((p as { max_tokens?: unknown }).max_tokens === 0) throw new RangeError(`バッチでは max_tokens: 0 を指定できません（${original}）`);
    const req = { custom_id, params: p };
    const size = enc.encode(JSON.stringify(req)).length + 1;
    if (size + 2 > maxBytes) throw new RangeError(`1 件の依頼が大きすぎます（${original}: ${size} バイト）`);
    if (cur.length >= maxRequests || bytes + size > maxBytes) {
      batches.push(cur);
      cur = [];
      bytes = 2;
    }
    cur.push(req);
    bytes += size;
  }
  if (cur.length) batches.push(cur);
  return { batches, idMap };
}

/** SDK が返す結果の形（必要な部分だけ） */
export interface BatchResult {
  custom_id: string;
  result:
    | { type: 'succeeded'; message: { content: { type: string; text?: string }[]; stop_reason?: string | null; usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } } }
    | { type: 'errored'; error: { type?: string; error?: { type: string; message?: string } } }
    | { type: 'canceled' }
    | { type: 'expired' };
}

export interface Collected {
  succeeded: { id: string; text: string; stopReason: string | null }[];
  errored: { id: string; errorType: string; message: string }[];
  canceled: string[];
  expired: string[];
  /** 依頼したのに結果が無い項目 */
  missing: string[];
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number };
}

export async function collectResults(results: Iterable<BatchResult> | AsyncIterable<BatchResult>, idMap: Record<string, string>): Promise<Collected> {
  const out: Collected = { succeeded: [], errored: [], canceled: [], expired: [], missing: [], usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } };
  const seen = new Set<string>();
  for await (const r of results as AsyncIterable<BatchResult>) {
    const id = idMap[r.custom_id];
    if (id === undefined) throw new RangeError(`依頼していない custom_id の結果です: ${r.custom_id}`);
    if (seen.has(r.custom_id)) continue;
    seen.add(r.custom_id);
    const res = r.result;
    if (res.type === 'succeeded') {
      const text = res.message.content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
      out.succeeded.push({ id, text, stopReason: res.message.stop_reason ?? null });
      const u = res.message.usage;
      if (u) {
        out.usage.input_tokens += u.input_tokens;
        out.usage.output_tokens += u.output_tokens;
        out.usage.cache_read_input_tokens += u.cache_read_input_tokens ?? 0;
        out.usage.cache_creation_input_tokens += u.cache_creation_input_tokens ?? 0;
      }
    } else if (res.type === 'errored') {
      const e = res.error.error ?? { type: res.error.type ?? 'unknown_error' };
      out.errored.push({ id, errorType: e.type, message: (e as { message?: string }).message ?? '' });
    } else if (res.type === 'canceled') out.canceled.push(id);
    else out.expired.push(id);
  }
  out.missing = Object.entries(idMap).filter(([cid]) => !seen.has(cid)).map(([, id]) => id);
  return out;
}

const RETRYABLE = new Set(['overloaded_error', 'api_error', 'rate_limit_error', 'timeout_error']);

/** 次のバッチで再試行する項目の ID と、再試行しない（依頼を直す必要がある）項目 */
export function retryPlan(c: Collected, { retryErrorTypes = RETRYABLE }: { retryErrorTypes?: Set<string> } = {}) {
  const retry = [...c.errored.filter((e) => retryErrorTypes.has(e.errorType)).map((e) => e.id), ...c.expired, ...c.canceled, ...c.missing];
  const needsFix = c.errored.filter((e) => !retryErrorTypes.has(e.errorType));
  // max_tokens で切れた成功も、上限を上げて再試行の候補として返す
  const truncated = c.succeeded.filter((s) => s.stopReason === 'max_tokens').map((s) => s.id);
  return { retry, needsFix, truncated };
}

/** バッチの状態（retrieve の結果）から、終わったか・どれだけ進んだかを読む */
export function batchProgress(b: { processing_status: string; request_counts: { processing: number; succeeded: number; errored: number; canceled: number; expired: number } }) {
  const c = b.request_counts;
  const total = c.processing + c.succeeded + c.errored + c.canceled + c.expired;
  return { ended: b.processing_status === 'ended', total, done: total - c.processing, ratio: total ? (total - c.processing) / total : 1 };
}
