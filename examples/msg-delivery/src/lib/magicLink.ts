/** メールの「ログインリンク」（マジックリンク）・招待リンク用トークン。推測不能な乱数を発行し、保存するのはハッシュのみ。有効期限・1 回限りの消費・メールアドレスとの紐付け・リダイレクト先の検証付き。保存先は注入式。 */
export type MagicRecord = { email: string; expiresAt: number; redirect?: string; /** 招待のように「このリンクで何を許可するか」を持たせる（組織・ロールなど）。JSON で保存できる値にする。 */ payload?: unknown };
export interface MagicStore {
  put(hash: string, rec: MagicRecord): Promise<void>;
  /** 取得と削除を不可分に行う（同じリンクの同時クリックで二重にログインさせないため）。無ければ null。DB なら DELETE ... RETURNING。 */
  take(hash: string): Promise<MagicRecord | null>;
}
export class MagicLinkError extends Error {
  constructor(public readonly code: 'invalid' | 'expired', message: string) {
    super(message);
    this.name = 'MagicLinkError';
  }
}

const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256Hex = async (s: string) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const toB64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** サイト内の相対パスだけを許可する（オープンリダイレクト対策）。`//evil.com` や `/\evil.com`、`https://...` は拒否して fallback を返す。 */
export function safeRedirect(path: string | null | undefined, fallback = '/'): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f]/.test(path)) return fallback;
  return path;
}

/** メモリ上のストア（開発・テスト用）。本番は DB／KV で take を原子的に実装する。 */
export function memoryMagicStore(): MagicStore & { size(): number } {
  const m = new Map<string, MagicRecord>();
  return { put: async (h, r) => void m.set(h, r), take: async (h) => { const r = m.get(h) ?? null; m.delete(h); return r; }, size: () => m.size };
}

/** トークンを発行して URL に埋め込む文字列を返す。保存されるのはハッシュなので、DB が漏れてもリンクは作れない。有効期限の既定は 15 分。 */
export async function createMagicToken(email: string, store: MagicStore, o: { ttlSec?: number; redirect?: string; payload?: unknown; now?: number } = {}): Promise<string> {
  const normalized = email.normalize('NFKC').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new RangeError('invalid email');
  const token = toB64u(crypto.getRandomValues(new Uint8Array(32)));
  await store.put(await sha256Hex(token), { email: normalized, expiresAt: (o.now ?? Date.now()) + (o.ttlSec ?? 900) * 1000, redirect: o.redirect === undefined ? undefined : safeRedirect(o.redirect), payload: o.payload });
  return token;
}

/** リンクを開いたときの検証。一度でも呼ぶとトークンは消える（期限切れでも消える）。成功時は確認済みのメールアドレスと遷移先を返す。 */
export async function consumeMagicToken(token: string, store: MagicStore, o: { now?: number } = {}): Promise<{ email: string; redirect: string; payload?: unknown }> {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) throw new MagicLinkError('invalid', 'invalid token');
  const rec = await store.take(await sha256Hex(token));
  if (!rec) throw new MagicLinkError('invalid', 'unknown or already used token');
  if ((o.now ?? Date.now()) > rec.expiresAt) throw new MagicLinkError('expired', 'token expired');
  return { email: rec.email, redirect: safeRedirect(rec.redirect), payload: rec.payload };
}
