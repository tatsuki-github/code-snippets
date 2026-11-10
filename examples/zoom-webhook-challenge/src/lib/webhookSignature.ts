/** Webhook 署名検証（Stripe / Slack / LINE / 汎用 HMAC）。パース・デコード前の生ボディで検証する。 */
export type WebhookBody = string | Uint8Array;
const enc = new TextEncoder();
const toBytes = (value: WebhookBody) => typeof value === 'string' ? enc.encode(value) : new Uint8Array(value);
const algorithm = { name: 'HMAC', hash: 'SHA-256' };
async function hmac(secret: WebhookBody, data: WebhookBody): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', toBytes(secret), algorithm, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, toBytes(data)));
}
function affixed(prefix: string, body: WebhookBody, suffix = ''): WebhookBody {
  if (!prefix && !suffix) return body;
  if (typeof body === 'string') return prefix + body + suffix;
  const head = enc.encode(prefix);
  const tail = enc.encode(suffix);
  const bytes = new Uint8Array(head.length + body.length + tail.length);
  bytes.set(head);
  bytes.set(body, head.length);
  bytes.set(tail, head.length + body.length);
  return bytes;
}
/** ミリ秒の現在時刻と、署名に含まれる秒単位のタイムスタンプを比較する。 */
export function isRecentWebhookTimestamp(timestamp: string, toleranceSec: number, now: number): boolean {
  const seconds = Number(timestamp);
  return /^\d+$/.test(timestamp) && Number.isSafeInteger(seconds) && Number.isFinite(now)
    && Number.isFinite(toleranceSec) && toleranceSec >= 0 && Math.abs(now / 1000 - seconds) <= toleranceSec;
}
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const encodeMac = (mac: Uint8Array, encoding: 'hex' | 'base64') => encoding === 'hex' ? toHex(mac) : toB64(mac);
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** 照合チャレンジなどに返す HMAC-SHA256 を生成する。 */
export async function signWebhookHmac(body: WebhookBody, secret: WebhookBody, encoding: 'hex' | 'base64' = 'hex'): Promise<string> {
  if (!secret?.length) throw new TypeError('Webhook HMAC key is empty');
  return encodeMac(await hmac(secret, body), encoding);
}

/** 汎用: 生バイトを保ったまま、サービス固有の署名対象を Web Crypto で検証する。 */
export async function verifyHmacSha256(
  rawBody: WebhookBody, secret: WebhookBody, signature: string | null | undefined,
  encoding: 'hex' | 'base64' = 'hex', { prefix = '', suffix = '' }: { prefix?: string; suffix?: string } = {},
): Promise<boolean> {
  if (!signature || !secret?.length) return false;
  const encoded = signature.trim();
  let mac: Uint8Array<ArrayBuffer>;
  if (encoding === 'hex') {
    if (!/^[0-9a-f]{64}$/.test(encoded)) return false;
    mac = Uint8Array.from(encoded.match(/../g)!, (byte) => parseInt(byte, 16));
  } else {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) return false;
    mac = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    if (toB64(mac) !== encoded) return false;
  }
  const signed = affixed(prefix, rawBody, suffix);
  const key = await crypto.subtle.importKey('raw', toBytes(secret), algorithm, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, mac, toBytes(signed));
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
  if (sigs.length === 0 || !isRecentWebhookTimestamp(t, toleranceSec, now)) return false;
  const expected = toHex(await hmac(secret, affixed(`${t}.`, rawBody)));
  return sigs.some((s) => safeEqual(expected, s));
}

/** Slack: X-Slack-Signature ("v0=hex") と X-Slack-Request-Timestamp。署名対象は `v0:${ts}:${body}`。 */
export async function verifySlackSignature(rawBody: WebhookBody, headers: { signature: string | null | undefined; timestamp: string | null | undefined }, signingSecret: string, toleranceSec = 300, now = Date.now()): Promise<boolean> {
  const { signature, timestamp } = headers;
  if (!signature || !signingSecret || !timestamp || !isRecentWebhookTimestamp(timestamp, toleranceSec, now)) return false;
  return safeEqual(`v0=${toHex(await hmac(signingSecret, affixed(`v0:${timestamp}:`, rawBody)))}`, signature);
}

/** LINE: x-line-signature は ボディの HMAC-SHA256 を Base64 にしたもの（チャネルシークレットが鍵）。 */
export const verifyLineSignature = (rawBody: WebhookBody, signature: string | null | undefined, channelSecret: string) => verifyHmacSha256(rawBody, channelSecret, signature, 'base64');
