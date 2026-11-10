/** Webhook 署名検証（Stripe / Slack / LINE / 汎用 HMAC）。パース・デコード前の生ボディで検証する。 */
export type WebhookBody = string | Uint8Array;
const enc = new TextEncoder();
async function hmac(secret: string, data: WebhookBody): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes));
}
function prefixed(prefix: string, body: WebhookBody): WebhookBody {
  if (typeof body === 'string') return prefix + body;
  const head = enc.encode(prefix);
  const bytes = new Uint8Array(head.length + body.length);
  bytes.set(head);
  bytes.set(body, head.length);
  return bytes;
}
function recent(timestamp: string, toleranceSec: number, now: number): boolean {
  const seconds = Number(timestamp);
  return /^\d+$/.test(timestamp) && Number.isSafeInteger(seconds) && Number.isFinite(now)
    && Number.isFinite(toleranceSec) && toleranceSec >= 0 && Math.abs(now / 1000 - seconds) <= toleranceSec;
}
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** 汎用: HMAC-SHA256 の hex または base64 署名を検証する。 */
export async function verifyHmacSha256(rawBody: WebhookBody, secret: string, signature: string | null | undefined, encoding: 'hex' | 'base64' = 'hex'): Promise<boolean> {
  if (!signature || !secret) return false;
  const mac = await hmac(secret, rawBody);
  return safeEqual(encoding === 'hex' ? toHex(mac) : toB64(mac), signature.trim());
}

/** Stripe: "t=タイムスタンプ,v1=署名[,v1=...]"。署名対象は `${t}.${body}`。再送攻撃防止にタイムスタンプ許容差を確認する。 */
export async function verifyStripeSignature(rawBody: WebhookBody, header: string | null | undefined, secret: string, toleranceSec = 300, now = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  let t = '';
  const sigs: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=');
    if (k?.trim() === 't' && v) t = v.trim();
    if (k?.trim() === 'v1' && v) sigs.push(v.trim());
  }
  if (sigs.length === 0 || !recent(t, toleranceSec, now)) return false;
  const expected = toHex(await hmac(secret, prefixed(`${t}.`, rawBody)));
  return sigs.some((s) => safeEqual(expected, s));
}

/** Slack: X-Slack-Signature ("v0=hex") と X-Slack-Request-Timestamp。署名対象は `v0:${ts}:${body}`。 */
export async function verifySlackSignature(rawBody: WebhookBody, headers: { signature: string | null | undefined; timestamp: string | null | undefined }, signingSecret: string, toleranceSec = 300, now = Date.now()): Promise<boolean> {
  const { signature, timestamp } = headers;
  if (!signature || !signingSecret || !timestamp || !recent(timestamp, toleranceSec, now)) return false;
  return safeEqual(`v0=${toHex(await hmac(signingSecret, prefixed(`v0:${timestamp}:`, rawBody)))}`, signature);
}

/** LINE: x-line-signature は ボディの HMAC-SHA256 を Base64 にしたもの（チャネルシークレットが鍵）。 */
export const verifyLineSignature = (rawBody: WebhookBody, signature: string | null | undefined, channelSecret: string) => verifyHmacSha256(rawBody, channelSecret, signature, 'base64');
