/**
 * サーバー（Server Components・Server Actions・Route Handlers）用の Supabase クライアント。
 * - next/headers の cookies() で Cookie を getAll / setAll する（@supabase/ssr 0.12 の方式。get/set/remove は非推奨）。
 * - 要求ごとに新しいクライアントを作る（Cookie と、認証 Cookie に付けるキャッシュ禁止ヘッダーが要求ごとのため）。
 * - Server Component からは Cookie を書けない（setAll が例外になる）。セッションの更新は proxy（supabaseProxy.ts）が
 *   行うので、ここでは握りつぶしてよい。
 * - 利用者の確認は getClaims()（JWT の署名を検証）か getUser()（Auth サーバーに問い合わせる）で行う。
 *   getSession() の user は Cookie の中身をそのまま返すだけなので、認可の判断に使わない。
 */
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { readSupabasePublicEnv } from './supabaseClients';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createSupabaseServerClient<Database = any>() {
  const cookieStore = await cookies();
  const { url, publishableKey } = readSupabasePublicEnv();
  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Component から呼ばれた場合は書けない。proxy がセッションを更新するので無視する
        }
      },
    },
  });
}

export interface CurrentUser {
  id: string;
  email: string | undefined;
  role: string | undefined;
}

/** ログイン中の利用者（JWT を検証した結果）。未ログイン・期限切れ・改ざんは null。 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const claims = data.claims;
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : undefined, role: typeof claims.role === 'string' ? claims.role : undefined };
}
