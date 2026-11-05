/** Claude (Anthropic Messages API) を SDK なしで呼ぶ最小クライアント: 再試行(429/5xx/529, retry-after 尊重)・タイムアウト・型付きエラー・プロンプトキャッシュ用ヘルパー。fetch は差し替え可能。 */
export type TextBlock = { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } };
export type ToolUseBlock = { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };
export type ToolResultBlock = { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };
export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;
export type Message = { role: 'user' | 'assistant'; content: string | ContentBlock[] };
export type ToolDefinition = { name: string; description: string; input_schema: Record<string, unknown> };

export type ClaudeRequest = {
  model: string; // 例: 'claude-sonnet-5-5'。利用可能なモデル ID はドキュメントで確認する
  max_tokens: number;
  messages: Message[];
  system?: string | TextBlock[];
  tools?: ToolDefinition[];
  tool_choice?: { type: 'auto' | 'any' | 'none' } | { type: 'tool'; name: string };
  temperature?: number;
  stop_sequences?: string[];
};
export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
export type ClaudeResponse = { id: string; type: 'message'; role: 'assistant'; model: string; content: (TextBlock | ToolUseBlock)[]; stop_reason: 'end_turn' | 'max_tokens' | 'stop_sequence' | 'tool_use' | 'pause_turn' | 'refusal' | null; usage: Usage };

export class ClaudeApiError extends Error {
  constructor(public readonly status: number, public readonly type: string, message: string, public readonly requestId?: string, public readonly retryable = false) {
    super(message);
    this.name = 'ClaudeApiError';
  }
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(n: string): string | null }; json(): Promise<unknown>; body?: ReadableStream<Uint8Array> | null }>;
export type ClaudeClientOptions = {
  apiKey: string; baseUrl?: string; maxRetries?: number; timeoutMs?: number; fetchImpl?: Fetch; sleep?: (ms: number) => Promise<void>; version?: string;
  /** 呼び出し側から中止する（画面が閉じられた・利用者が停止した等）。中止は再試行しない。ストリーミング中なら本文の読み取りも止まる。 */
  signal?: AbortSignal;
};

const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504, 529]);
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 再試行の待ち時間: retry-after があればそれを優先、無ければ指数バックオフ + ジッター。 */
export function backoffMs(attempt: number, retryAfter: string | null, base = 500, max = 20_000): number {
  const sec = retryAfter === null ? NaN : Number(retryAfter);
  if (Number.isFinite(sec) && sec >= 0) return Math.min(max, sec * 1000);
  return Math.min(max, base * 2 ** attempt) * (0.5 + Math.random() / 2);
}

/** 低レベル: リクエストを送り、成功した Response（stream 用に未消費）を返す。HTTP エラーは ClaudeApiError。 */
export async function sendRequest(body: ClaudeRequest & { stream?: boolean }, o: ClaudeClientOptions) {
  if (!o.apiKey) throw new ClaudeApiError(0, 'authentication_error', 'apiKey is required');
  const f = o.fetchImpl ?? (fetch as unknown as Fetch);
  const sleep = o.sleep ?? defaultSleep;
  const max = o.maxRetries ?? 2;
  for (let attempt = 0; ; attempt++) {
    if (o.signal?.aborted) throw new ClaudeApiError(0, 'aborted', 'request aborted', undefined, false);
    const ctrl = new AbortController();
    o.signal?.addEventListener('abort', () => ctrl.abort(), { once: true }); // 応答本文の読み取り中の中止にも効く
    const timer = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 60_000);
    try {
      const res = await f(`${o.baseUrl ?? 'https://api.anthropic.com'}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': o.apiKey, 'anthropic-version': o.version ?? '2023-06-01' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (res.ok) {
        clearTimeout(timer);
        return res;
      }
      const err = (await res.json().catch(() => ({}))) as { error?: { type?: string; message?: string } };
      const e = new ClaudeApiError(res.status, err.error?.type ?? 'api_error', err.error?.message ?? `HTTP ${res.status}`, res.headers.get('request-id') ?? undefined, RETRYABLE.has(res.status));
      if (!e.retryable || attempt >= max) throw e;
      clearTimeout(timer);
      await sleep(backoffMs(attempt, res.headers.get('retry-after')));
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof ClaudeApiError) {
        if (!e.retryable || attempt >= max) throw e;
        continue;
      }
      if (o.signal?.aborted) throw new ClaudeApiError(0, 'aborted', 'request aborted', undefined, false);
      // ネットワークエラー/タイムアウトは再試行
      if (attempt >= max) throw new ClaudeApiError(0, 'connection_error', (e as Error).message || 'network error', undefined, true);
      await sleep(backoffMs(attempt, null));
    }
  }
}

export async function callClaude(request: ClaudeRequest, options: ClaudeClientOptions): Promise<ClaudeResponse> {
  const res = await sendRequest(request, options);
  return (await res.json()) as ClaudeResponse;
}

/** 応答のテキストブロックを連結する。 */
export const textOf = (r: Pick<ClaudeResponse, 'content'>) => r.content.filter((b): b is TextBlock => b.type === 'text').map((b) => b.text).join('');
/** 長い共通プロンプト（社内規程・ドキュメント等）をキャッシュ対象にする system ブロックを作る。 */
export const cachedSystem = (text: string): TextBlock[] => [{ type: 'text', text, cache_control: { type: 'ephemeral' } }];
