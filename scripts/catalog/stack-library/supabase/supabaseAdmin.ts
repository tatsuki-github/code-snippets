/**
 * secret キー（旧 service_role キー）で動く管理用の Supabase クライアント。サーバー専用。
 * - RLS を素通りする（全テナントの全行を読み書きできる）。利用者の要求をそのまま渡さず、呼ぶ前に権限を必ず確かめる。
 * - 'server-only' を import しているので、クライアント コンポーネントから import するとビルドが失敗する。
 * - キーは SUPABASE_SECRET_KEY（または旧 SUPABASE_SERVICE_ROLE_KEY）。絶対に NEXT_PUBLIC_ を付けない・ログに出さない・
 *   ブラウザーへ返さない。漏れたら即座にダッシュボードで再発行する。
 * - 利用者のセッションを持たない（Cookie を読まない・保存しない）。
 */
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { isSecretKey } from './supabaseClients';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createSupabaseAdminClient<Database = any>(
  env: Record<string, string | undefined> = {
    SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
  },
) {
  if (typeof window !== 'undefined') throw new Error('管理用クライアントはブラウザーでは作れません');
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !/^https?:\/\//.test(url)) throw new Error('SUPABASE_URL を設定してください');
  if (!key) throw new Error('SUPABASE_SECRET_KEY を設定してください（サーバーの環境変数だけに置く）');
  if (!isSecretKey(key)) throw new Error('SUPABASE_SECRET_KEY に secret / service_role 以外のキーが入っています');
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
