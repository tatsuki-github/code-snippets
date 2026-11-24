/**
 * API キーの発行・検証・ローテーション（外部連携・B2B の API 用）
 *
 * - 形式: `<接頭辞>_<環境>_<ID 12 文字>_<秘密 32 文字>_<チェック 6 文字>`（例: sk_live_…）。
 *   接頭辞でキーの種類が分かり、GitHub の secret scanning などで漏えいを検出しやすい。チェックで打ち間違いを DB に問い合わせる前に弾く
 * - 保存するのは ID と SHA-256 ハッシュ（と表示用の末尾 4 文字）だけ。平文は発行時に 1 回だけ返す
 * - 検証: ID で引き、ハッシュを定数時間で比較。失効・期限切れ・スコープ不足を区別して返す
 * - ローテーション: 新しいキーを発行し、古いキーには猶予期限（graceMs）を付けて、その間は両方使えるようにする
 * - 秘密は 190 bit 以上の乱数なので、パスワード用の遅いハッシュ（bcrypt 等）ではなく SHA-256 で十分
 */

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const enc = new TextEncoder();

function randomString(length: number): string {
  // 62 文字へ偏りなく割り当てる（248 以上の値は捨てて引き直す）
  let out = '';
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < 248 && out.length < length) out += ALPHABET[b % 62];
    }
  }
  return out;
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

function checksum(body: string): string {
  // CRC32 を base62 で 6 文字（打ち間違い検出用。安全性には使わない）
  let c = ~0;
  for (const byte of enc.encode(body)) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  let n = (~c >>> 0);
  let s = '';
  for (let i = 0; i < 6; i++, n = Math.floor(n / 62)) s = ALPHABET[n % 62] + s;
  return s;
}

function equalHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export interface StoredApiKey {
  id: string;
  prefix: string;
  env: 'live' | 'test';
  hash: string;
  /** 表示用（"…a1B2"） */
  last4: string;
  ownerId: string;
  scopes: string[];
  createdAt: number;
  expiresAt?: number;
  revokedAt?: number;
  /** ローテーションで置き換えられたとき、この時刻まで使える */
  graceUntil?: number;
  lastUsedAt?: number;
}

export interface IssueOptions {
  prefix?: string;
  env?: 'live' | 'test';
  ownerId: string;
  scopes: string[];
  ttlMs?: number;
  now?: number;
}

const KEY_RE = /^([a-z]{2,8})_(live|test)_([0-9A-Za-z]{12})_([0-9A-Za-z]{32})_([0-9A-Za-z]{6})$/;

/** キーを発行する。plaintext は利用者に一度だけ見せ、record を保存する */
export async function issueApiKey({ prefix = 'sk', env = 'live', ownerId, scopes, ttlMs, now = Date.now() }: IssueOptions) {
  if (!/^[a-z]{2,8}$/.test(prefix)) throw new RangeError('prefix must be 2-8 lowercase letters');
  const id = randomString(12);
  const secret = randomString(32);
  const body = `${prefix}_${env}_${id}_${secret}`;
  const plaintext = `${body}_${checksum(body)}`;
  const record: StoredApiKey = { id, prefix, env, hash: await sha256Hex(plaintext), last4: secret.slice(-4), ownerId, scopes: [...new Set(scopes)], createdAt: now, ...(ttlMs ? { expiresAt: now + ttlMs } : {}) };
  return { plaintext, record };
}

/** 形式とチェックだけを見る（DB に問い合わせる前の判定） */
export function parseApiKey(key: string): { prefix: string; env: 'live' | 'test'; id: string } | null {
  const m = KEY_RE.exec(key.trim());
  if (!m) return null;
  const body = key.trim().slice(0, -7);
  if (checksum(body) !== m[5]) return null;
  return { prefix: m[1]!, env: m[2] as 'live' | 'test', id: m[3]! };
}

export type VerifyResult =
  | { ok: true; key: StoredApiKey }
  | { ok: false; reason: 'malformed' | 'not_found' | 'revoked' | 'expired' | 'insufficient_scope'; status: 401 | 403 };

/**
 * 受け取ったキーを検証する。find は ID でキーを 1 件引く関数（DB）。
 * requiredScopes は全部を満たす必要がある（"*" を持つキーはすべて許可）
 */
export async function verifyApiKey(key: string | null | undefined, find: (id: string) => Promise<StoredApiKey | null | undefined>, { requiredScopes = [], now = Date.now(), env }: { requiredScopes?: string[]; now?: number; env?: 'live' | 'test' } = {}): Promise<VerifyResult> {
  const parsed = key ? parseApiKey(key) : null;
  if (!parsed || (env && parsed.env !== env)) return { ok: false, reason: 'malformed', status: 401 };
  const stored = await find(parsed.id);
  // 見つからない場合も同じ程度の計算をして、ID の有無を応答時間から推測しにくくする
  const hash = await sha256Hex(key!.trim());
  if (!stored || !equalHex(hash, stored.hash)) return { ok: false, reason: 'not_found', status: 401 };
  if (stored.revokedAt !== undefined && stored.revokedAt <= now) return { ok: false, reason: 'revoked', status: 401 };
  if ((stored.expiresAt !== undefined && stored.expiresAt <= now) || (stored.graceUntil !== undefined && stored.graceUntil <= now)) return { ok: false, reason: 'expired', status: 401 };
  if (!stored.scopes.includes('*') && !requiredScopes.every((s) => stored.scopes.includes(s))) return { ok: false, reason: 'insufficient_scope', status: 403 };
  return { ok: true, key: stored };
}

/** ローテーション: 新しいキーを発行し、古いキーに猶予期限を付けた更新後のレコードを返す（両方を保存する） */
export async function rotateApiKey(old: StoredApiKey, { graceMs = 7 * 24 * 3600_000, prefix, env, now = Date.now() }: { graceMs?: number; prefix?: string; env?: 'live' | 'test'; now?: number } = {}) {
  const next = await issueApiKey({ prefix: prefix ?? old.prefix, env: env ?? old.env, ownerId: old.ownerId, scopes: old.scopes, now, ...(old.expiresAt ? { ttlMs: old.expiresAt - old.createdAt } : {}) });
  const graceUntil = Math.min(now + graceMs, old.graceUntil ?? Infinity, old.expiresAt ?? Infinity);
  return { ...next, previous: { ...old, graceUntil } };
}

/** Authorization: Bearer / X-API-Key からキーを取り出す */
export function apiKeyFromHeaders(headers: Headers): string | null {
  const auth = headers.get('authorization');
  if (auth && /^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, '').trim();
  return headers.get('x-api-key')?.trim() || null;
}
