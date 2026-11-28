/**
 * ブラウザー（クライアント コンポーネント）用の Supabase クライアント。
 * - @supabase/ssr の createBrowserClient はブラウザーでは既定で 1 つだけ作られる（isSingleton）。何度呼んでもよい。
 * - セッションは Cookie に保存され、サーバー（supabaseServer.ts）と proxy（supabaseProxy.ts）が同じセッションを読む。
 * - ここで使えるのは publishable キーだけ。データの保護は RLS で行う（ブラウザーのコードは利用者が自由に書き換えられる）。
 */
import { createBrowserClient } from '@supabase/ssr';
import { readSupabasePublicEnv } from './supabaseClients';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createSupabaseBrowserClient<Database = any>() {
  const { url, publishableKey } = readSupabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
