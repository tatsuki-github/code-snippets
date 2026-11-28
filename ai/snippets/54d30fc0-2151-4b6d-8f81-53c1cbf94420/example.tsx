/**
 * Auth.js v5 の組み込み例（Next.js 16 App Router）。1 ファイルにまとめてあるが、実際は下のコメントのファイルに分けて置く。
 *
 * 1) auth.ts（プロジェクト直下）: authjsConfig.ts をそのまま置く（authjsPolicy.ts も同じ場所に）。
 * 2) app/api/auth/[...nextauth]/route.ts:
 *      export { GET, POST } from '@/auth'          // handlers を分割代入で再エクスポートする形でもよい
 *    （このスニペットでは下の `GET` / `POST` の定義と同じ）
 * 3) proxy.ts（Next.js 16 で middleware.ts から改名。関数名も proxy）:
 *      export { auth as proxy } from '@/auth'      // callbacks.authorized が到達を判定する
 *      export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
 *    config は proxy.ts の中に直接書く（ビルド時に静的に読まれるため、別ファイルからの再エクスポートは不可）。
 * 4) .env.local:
 *      AUTH_SECRET=...（npx auth secret）
 *      AUTH_ALLOWED_DOMAINS=example.co.jp
 *      AUTH_ADMIN_EMAILS=admin@example.co.jp
 *      AUTH_GOOGLE_ID=... / AUTH_GOOGLE_SECRET=...
 *      AUTH_MICROSOFT_ENTRA_ID_ID=... / AUTH_MICROSOFT_ENTRA_ID_SECRET=... / AUTH_MICROSOFT_ENTRA_ID_ISSUER=https://login.microsoftonline.com/<テナントID>/v2.0
 *    各プロバイダーのリダイレクト URI は https://<ホスト>/api/auth/callback/<github|google|microsoft-entra-id>。
 * 5) 権限不足の画面は /403 にリダイレクトされるので、app/403/page.tsx を用意する（ACCESS_RULES と合わせて変えてよい）。
 */
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { AuthzError, auth, handlers, requireRole, requireUser, signIn, signOut, withRole } from './authjsConfig';
import { getSessionUser, hasRole } from './authjsPolicy';

// --- app/api/auth/[...nextauth]/route.ts ---
export const { GET, POST } = handlers;

// --- proxy.ts（独自の処理を足す場合）---
// auth(fn) で包むと req.auth にセッションが入る。到達判定は callbacks.authorized が先に行う。
export const proxy = auth((req) => {
  const user = getSessionUser(req.auth);
  const res = NextResponse.next();
  if (user) res.headers.set('x-user-role', user.role);
  return res;
});

// --- app/dashboard/page.tsx（Server Component）---
export async function DashboardPage() {
  const user = getSessionUser(await auth());
  if (!user) redirect('/login');
  return (
    <main>
      <p>{user.name ?? user.email} さん（{user.role}）</p>
      {hasRole(user.role, 'admin') && <a href="/admin">管理画面</a>}
      <form
        action={async () => {
          'use server';
          await signOut({ redirectTo: '/' });
        }}
      >
        <button type="submit">ログアウト</button>
      </form>
    </main>
  );
}

// --- app/login/page.tsx ---
export function LoginPage() {
  return (
    <main>
      {(['google', 'microsoft-entra-id', 'github'] as const).map((provider) => (
        <form
          key={provider}
          action={async () => {
            'use server';
            await signIn(provider, { redirectTo: '/dashboard' });
          }}
        >
          <button type="submit">{provider} でログイン</button>
        </form>
      ))}
    </main>
  );
}

// --- app/admin/actions.ts（'use server' をファイル先頭に書く）---
export async function deleteProject(formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  'use server';
  try {
    const admin = await requireRole('admin'); // 画面を隠すだけでなく、Server Action の中で必ず確認する
    const id = String(formData.get('id') ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, error: 'id が不正です' };
    console.info('削除', { id, by: admin.id });
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthzError) return { ok: false, error: e.message };
    throw e;
  }
}

// --- app/api/me/route.ts ---
export async function meRoute(): Promise<Response> {
  try {
    const user = await requireUser();
    return Response.json({ id: user.id, role: user.role });
  } catch (e) {
    if (e instanceof AuthzError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}

// --- app/api/admin/users/route.ts（withRole で包む）---
export const adminUsersRoute = withRole('admin', async (_req, user) => Response.json({ requestedBy: user.id, users: [] }));
