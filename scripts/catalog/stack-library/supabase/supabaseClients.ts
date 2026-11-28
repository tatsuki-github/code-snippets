/**
 * Supabase を Next.js（App Router）で使うときの共通設定。ブラウザー・サーバー・proxy・管理用の各クライアント
 * （supabaseBrowser.ts / supabaseServer.ts / supabaseProxy.ts / supabaseAdmin.ts）がここを使う。
 * - 公開してよいのは URL と publishable キー（旧 anon キー）だけ。NEXT_PUBLIC_ の変数はビルド時にブラウザー向けの
 *   JS に埋め込まれる。secret キー（旧 service_role キー）を NEXT_PUBLIC_ に入れていたら起動時に止める。
 * - Next.js が NEXT_PUBLIC_ の値を埋め込むのは `process.env.NEXT_PUBLIC_X` と字句どおりに書いた箇所だけなので、
 *   既定の引数でそのまま参照している（process.env[name] のような動的な参照にしない）。
 * - safeNextPath: ログイン後の戻り先（?next=）を同一オリジンのパスに限定する（オープンリダイレクト対策）。
 */
import { z } from 'zod';

export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

const SupabaseUrl = z
  .string({ error: 'NEXT_PUBLIC_SUPABASE_URL を設定してください' })
  .url('NEXT_PUBLIC_SUPABASE_URL の形式が不正です')
  .refine((u) => {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' || (protocol === 'http:' && ['localhost', '127.0.0.1', 'host.docker.internal'].includes(hostname));
  }, 'Supabase の URL は https（ローカル開発は http://localhost も可）にしてください')
  .transform((u) => u.replace(/\/+$/, ''));

/** JWT 形式の旧キーなら role を読む（署名は検証しない。誤設定の検出だけに使う）。 */
function legacyJwtRole(key: string): string | undefined {
  const parts = key.split('.');
  if (parts.length !== 3) return undefined;
  try {
    const json = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json?.role === 'string' ? json.role : undefined;
  } catch {
    return undefined;
  }
}

/** キーが secret（サーバー専用）なら true。 */
export function isSecretKey(key: string): boolean {
  return key.startsWith('sb_secret_') || legacyJwtRole(key) === 'service_role';
}

/**
 * ブラウザーにも出してよい設定を読む。publishable キーがなければ旧 anon キーを使う。
 * secret キーが入っていたら例外（ブラウザーへの漏えいを防ぐ）。
 */
export function readSupabasePublicEnv(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
): SupabasePublicEnv {
  const url = SupabaseUrl.parse(env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!publishableKey) throw new Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY（または旧 NEXT_PUBLIC_SUPABASE_ANON_KEY）を設定してください');
  if (isSecretKey(publishableKey)) {
    throw new Error('公開用の環境変数に secret / service_role キーが入っています。publishable（anon）キーに替え、secret キーを再発行してください');
  }
  return { url, publishableKey };
}

/**
 * 認証のメール・OAuth の戻り先に使うサイトのオリジン。Host ヘッダーは偽装できるので使わず、環境変数で固定する。
 * Vercel のプレビューでは NEXT_PUBLIC_VERCEL_URL を使う（Supabase 側の Redirect URLs に許可の登録が要る）。
 */
export function getSiteOrigin(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VERCEL_URL: process.env.NEXT_PUBLIC_VERCEL_URL,
  },
): string {
  const raw = env.NEXT_PUBLIC_SITE_URL || (env.NEXT_PUBLIC_VERCEL_URL ? `https://${env.NEXT_PUBLIC_VERCEL_URL}` : '');
  if (!raw) throw new Error('NEXT_PUBLIC_SITE_URL を設定してください（例: https://app.example.com、開発は http://localhost:3000）');
  const u = new URL(raw);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) {
    throw new Error('NEXT_PUBLIC_SITE_URL は https にしてください');
  }
  return u.origin;
}

/**
 * ?next= の値を「同一オリジンのパス」に限定する。外部 URL・//evil.example・/\evil・制御文字・長すぎる値は fallback。
 * 戻り値は「/path?query#hash」の形（オリジンは含めない）。
 */
export function safeNextPath(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string' || next.length === 0 || next.length > 2048) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\u0000-\u001f\u007f]/.test(next)) return fallback;
  const base = 'https://next-path.invalid';
  let u: URL;
  try {
    u = new URL(next, base);
  } catch {
    return fallback;
  }
  if (u.origin !== base) return fallback;
  return `${u.pathname}${u.search}${u.hash}`;
}
