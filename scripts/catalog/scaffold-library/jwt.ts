/** HS256 の JWT 署名・検証（Web Crypto のみ。Node 20+/Workers/Deno/ブラウザで動作）。alg は HS256 に固定し、"none" や他アルゴリズムは拒否する。 */
export type JwtPayload = {
  iss?: string;
  sub?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  iat?: number;
  [claim: string]: unknown;
};

export type JwtErrorCode = 'malformed' | 'bad_algorithm' | 'bad_signature' | 'expired' | 'not_yet_valid' | 'bad_issuer' | 'bad_audience' | 'weak_secret';
export class JwtError extends Error {
  constructor(public readonly code: JwtErrorCode, message: string) {
    super(message);
    this.name = 'JwtError';
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const MIN_SECRET_BYTES = 32;

function toB64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64u(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new JwtError('malformed', 'invalid base64url');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const raw = enc.encode(secret);
  if (raw.byteLength < MIN_SECRET_BYTES) throw new JwtError('weak_secret', `secret must be at least ${MIN_SECRET_BYTES} bytes`);
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export type SignOptions = { expiresInSec?: number; notBeforeSec?: number; now?: number };
export async function signJwt(payload: JwtPayload, secret: string, options: SignOptions = {}): Promise<string> {
  const nowSec = Math.floor((options.now ?? Date.now()) / 1000);
  const body: JwtPayload = { iat: nowSec, ...payload };
  if (options.expiresInSec !== undefined) body.exp = nowSec + options.expiresInSec;
  if (options.notBeforeSec !== undefined) body.nbf = nowSec + options.notBeforeSec;
  const head = toB64u(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const data = `${head}.${toB64u(enc.encode(JSON.stringify(body)))}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(data));
  return `${data}.${toB64u(new Uint8Array(sig))}`;
}

/** requireExp は既定 true: exp のないトークンは期限切れとして拒否する（無期限トークンを受け付けない）。外部から渡される exp なしトークンを意図して受け付ける場合だけ false にする。 */
export type VerifyOptions = { issuer?: string; audience?: string; clockToleranceSec?: number; now?: number; requireExp?: boolean };
export async function verifyJwt<T extends JwtPayload = JwtPayload>(token: string, secret: string, options: VerifyOptions = {}): Promise<T> {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || parts.some((p) => !p)) throw new JwtError('malformed', 'token must have three parts');
  const [h, p, s] = parts as [string, string, string];
  let header: { alg?: unknown; crit?: unknown };
  let payload: T;
  try {
    header = JSON.parse(dec.decode(fromB64u(h)));
    payload = JSON.parse(dec.decode(fromB64u(p)));
  } catch (e) {
    if (e instanceof JwtError) throw e;
    throw new JwtError('malformed', 'invalid JSON');
  }
  if (!header || header.alg !== 'HS256') throw new JwtError('bad_algorithm', 'only HS256 is accepted');
  // crit は「この拡張を理解できなければ拒否せよ」という指定（RFC 7515 4.1.11）。理解する拡張はないので、あれば拒否する
  if (header.crit !== undefined) throw new JwtError('malformed', 'unsupported critical header');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new JwtError('malformed', 'payload must be an object');
  // subtle.verify は定数時間比較。署名を先に検証してから claim を信用する。
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), fromB64u(s) as BufferSource, enc.encode(`${h}.${p}`));
  if (!ok) throw new JwtError('bad_signature', 'signature mismatch');
  const now = Math.floor((options.now ?? Date.now()) / 1000);
  const tol = options.clockToleranceSec ?? 0;
  if (payload.exp === undefined && (options.requireExp ?? true)) throw new JwtError('expired', 'exp claim is required');
  if (payload.exp !== undefined && (typeof payload.exp !== 'number' || now >= payload.exp + tol)) throw new JwtError('expired', 'token expired');
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || now < payload.nbf - tol)) throw new JwtError('not_yet_valid', 'token not yet valid');
  if (options.issuer !== undefined && payload.iss !== options.issuer) throw new JwtError('bad_issuer', 'unexpected issuer');
  if (options.audience !== undefined) {
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes(options.audience)) throw new JwtError('bad_audience', 'unexpected audience');
  }
  return payload;
}
