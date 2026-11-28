/**
 * 使用例: Next.js 16（App Router）での置き場所。
 *   src/lib/supabase/env.ts     … supabaseClients.ts
 *   src/lib/supabase/client.ts  … supabaseBrowser.ts
 *   src/lib/supabase/server.ts  … supabaseServer.ts
 *   src/lib/supabase/proxy.ts   … supabaseProxy.ts
 *   src/lib/supabase/admin.ts   … supabaseAdmin.ts（npm install server-only）
 *   proxy.ts（src/ を使うなら src/proxy.ts）… 下の proxy と config
 * 環境変数（.env.local）:
 *   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...（旧プロジェクトは NEXT_PUBLIC_SUPABASE_ANON_KEY）
 *   NEXT_PUBLIC_SITE_URL=http://localhost:3000
 *   SUPABASE_SECRET_KEY=sb_secret_...（サーバーだけ。NEXT_PUBLIC_ を付けない）
 */
import { useEffect, useState } from 'react';
import type { NextRequest } from 'next/server';
import { createSupabaseBrowserClient } from './supabaseBrowser';
import { updateSession } from './supabaseProxy';

// ---- proxy.ts（そのまま置く。matcher は定数で書く） ----
export async function proxy(request: NextRequest) {
  return updateSession(request, { protectedPaths: ['/dashboard', '/settings'], loginPath: '/login' });
}
export const config = {
  // 静的ファイル・画像最適化・favicon などでは動かさない
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};

// ---- app/dashboard/page.tsx（Server Component。'use client' のファイルには書かない） ----
// import { redirect } from 'next/navigation';
// import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
// export default async function DashboardPage() {
//   const user = await getCurrentUser();
//   if (!user) redirect('/login?next=/dashboard');
//   const supabase = await createSupabaseServerClient();
//   const { data: projects, error } = await supabase.from('projects').select('id, name').order('created_at', { ascending: false }).limit(20);
//   if (error) throw error;
//   return <ul>{projects.map((p) => <li key={p.id}>{p.name}</li>)}</ul>;
// }

// ---- 管理用（Route Handler / Server Action / バッチだけ） ----
// import { createSupabaseAdminClient } from '@/lib/supabase/admin';
// const admin = createSupabaseAdminClient();
// await admin.auth.admin.inviteUserByEmail(email); // 呼ぶ前に、操作者が管理者であることを確かめる

// ---- クライアント コンポーネント（実際は先頭に 'use client' を書いた別ファイルに置く） ----
export function SignedInEmail() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabase.auth.getClaims().then(({ data }) => setEmail(typeof data?.claims.email === 'string' ? data.claims.email : null));
    // ほかのタブでのログイン・ログアウトに追従する
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setEmail(session?.user.email ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  return <span>{email ?? '未ログイン'}</span>;
}
