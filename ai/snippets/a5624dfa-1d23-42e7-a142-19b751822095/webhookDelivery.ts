import { isPublicHttpsUrl, resolvesToPublic } from './safeUrl';

/**
 * 外部（顧客のサーバー）へ Webhook を送る側の部品: 署名つき送信・安全な宛先の検査・再試行の間隔・結果の分類。
 * 署名の形式は Stripe と同じ `t=<秒>,v1=<HMAC-SHA256(t + "." + 本文)>` で、受信側は verifyWebhookSignature（または Stripe 互換の検証）で確認できる。
 * 保存（配信状況の表）と定期実行は呼び出し側で行う: deliverWebhook の結果の retryable と nextAttemptAt を使って次回の実行時刻を決める。
 */
export type WebhookEvent = { id: string; type: string; createdAt: string; data: unknown };

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
/** 署名ヘッダー値を作る。timestampSec は送信時刻（秒）。再送のたびに作り直す（古い署名は受信側で拒否されるため）。 */
export async function signWebhook(secret: string, body: string, timestampSec: number): Promise<string> {
  if (!secret) throw new RangeError('secret is required');
  return `t=${timestampSec},v1=${await hmacHex(secret, `${timestampSec}.${body}`)}`;
}
/** 受信側向けの検証（このライブラリで送ったものを自社の別システムで受ける場合など）。許容時間を超えた古い署名・改ざん・形式違いは false。 */
export async function verifyWebhookSignature(secret: string, body: string, header: string | null | undefined, o: { toleranceSec?: number; nowSec?: number } = {}): Promise<boolean> {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!m) return false;
  const now = o.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(m[1])) > (o.toleranceSec ?? 300)) return false;
  const expected = await hmacHex(secret, `${m[1]}.${body}`);
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= expected.charCodeAt(i) ^ m[2]!.charCodeAt(i);
  return diff === 0;
}

/** 再試行の間隔（秒）。既定は 1 分・5 分・30 分・2 時間・6 時間・24 時間（初回 + 6 回再試行）。 */
export const DEFAULT_RETRY_SCHEDULE_SEC: readonly number[] = [60, 300, 1800, 7200, 21600, 86400];
/** attempt 回目（1 始まり）の失敗後に次を実行する時刻(ミリ秒)。回数を使い切ったら null（配信を諦める）。±10% のゆらぎで再送の集中を避ける。 */
export function nextAttemptAt(attempt: number, nowMs: number, o: { schedule?: readonly number[]; random?: () => number } = {}): number | null {
  const schedule = o.schedule ?? DEFAULT_RETRY_SCHEDULE_SEC;
  if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError('attempt must be >= 1');
  const s = schedule[attempt - 1];
  if (s === undefined) return null;
  return nowMs + Math.round(s * 1000 * (0.9 + (o.random ?? Math.random)() * 0.2));
}

export type DeliveryResult = { ok: boolean; status?: number; error?: 'unsafe_url' | 'timeout' | 'network' | 'redirect' | 'http_error'; bodyExcerpt?: string; durationMs: number; retryable: boolean };
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; redirect: 'manual'; signal: AbortSignal }) => Promise<{ status: number; text(): Promise<string> }>;
export type DeliverOptions = {
  url: string; secret: string; event: WebhookEvent; fetchImpl?: Fetch; timeoutMs?: number; nowMs?: number;
  /** DNS 解決の結果も検査する場合に渡す（ホスト名 → IP の一覧）。 */
  resolve?: (host: string) => Promise<string[]>; allowedPorts?: readonly number[];
};

/**
 * 1 回送る。成功は 2xx。リダイレクトは辿らない（宛先を内部へ誘導されるため。3xx は失敗）。
 * retryable: ネットワーク障害・タイムアウト・408/429/5xx は true（再試行する）、他の 4xx・3xx・安全でない宛先は false（直らないので諦める）。
 */
export async function deliverWebhook(o: DeliverOptions): Promise<DeliveryResult> {
  const t0 = Date.now();
  const done = (r: Omit<DeliveryResult, 'durationMs'>): DeliveryResult => ({ ...r, durationMs: Date.now() - t0 });
  if (!isPublicHttpsUrl(o.url, { allowedPorts: o.allowedPorts }) || (o.resolve && !(await resolvesToPublic(o.url, o.resolve)).ok)) return done({ ok: false, error: 'unsafe_url', retryable: false });
  const body = JSON.stringify(o.event);
  const ts = Math.floor((o.nowMs ?? Date.now()) / 1000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 10_000);
  try {
    const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))(o.url, {
      method: 'POST', redirect: 'manual', signal: ctrl.signal, body,
      headers: { 'content-type': 'application/json', 'user-agent': 'webhook-delivery/1.0', 'x-webhook-id': o.event.id, 'x-webhook-timestamp': String(ts), 'x-webhook-signature': await signWebhook(o.secret, body, ts) },
    });
    const excerpt = (await res.text().catch(() => '')).slice(0, 500);
    if (res.status >= 200 && res.status < 300) return done({ ok: true, status: res.status, retryable: false });
    if (res.status >= 300 && res.status < 400) return done({ ok: false, status: res.status, error: 'redirect', bodyExcerpt: excerpt, retryable: false });
    return done({ ok: false, status: res.status, error: 'http_error', bodyExcerpt: excerpt, retryable: res.status === 408 || res.status === 429 || res.status >= 500 });
  } catch (e) {
    return done({ ok: false, error: (e as Error).name === 'AbortError' ? 'timeout' : 'network', retryable: true });
  } finally {
    clearTimeout(timer);
  }
}
