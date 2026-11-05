/** Webhook 署名検証（Stripe / Slack / LINE / 汎用 HMAC）。必ず「パース前の生ボディ文字列」で検証すること。 */
const enc = new TextEncoder();
async function hmac(secret: string, data: string, hash: 'SHA-256' = 'SHA-256'): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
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
export async function verifyHmacSha256(rawBody: string, secret: string, signature: string | null | undefined, encoding: 'hex' | 'base64' = 'hex'): Promise<boolean> {
  if (!signature || !secret) return false;
  const mac = await hmac(secret, rawBody);
  return safeEqual(encoding === 'hex' ? toHex(mac) : toB64(mac), signature.trim());
}

/** Stripe: "t=タイムスタンプ,v1=署名[,v1=...]"。署名対象は `${t}.${body}`。再送攻撃防止にタイムスタンプ許容差を確認する。 */
export async function verifyStripeSignature(rawBody: string, header: string | null | undefined, secret: string, toleranceSec = 300, now = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  let t = '';
  const sigs: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=');
    if (k?.trim() === 't' && v) t = v.trim();
    if (k?.trim() === 'v1' && v) sigs.push(v.trim());
  }
  const ts = Number(t);
  if (!Number.isInteger(ts) || sigs.length === 0 || Math.abs(now / 1000 - ts) > toleranceSec) return false;
  const expected = toHex(await hmac(secret, `${t}.${rawBody}`));
  return sigs.some((s) => safeEqual(expected, s));
}

/** Slack: X-Slack-Signature ("v0=hex") と X-Slack-Request-Timestamp。署名対象は `v0:${ts}:${body}`。 */
export async function verifySlackSignature(rawBody: string, headers: { signature: string | null | undefined; timestamp: string | null | undefined }, signingSecret: string, toleranceSec = 300, now = Date.now()): Promise<boolean> {
  const { signature, timestamp } = headers;
  const ts = Number(timestamp);
  if (!signature || !Number.isInteger(ts) || Math.abs(now / 1000 - ts) > toleranceSec) return false;
  return safeEqual(`v0=${toHex(await hmac(signingSecret, `v0:${timestamp}:${rawBody}`))}`, signature);
}

/** LINE: x-line-signature は ボディの HMAC-SHA256 を Base64 にしたもの（チャネルシークレットが鍵）。 */
export const verifyLineSignature = (rawBody: string, signature: string | null | undefined, channelSecret: string) => verifyHmacSha256(rawBody, channelSecret, signature, 'base64');
