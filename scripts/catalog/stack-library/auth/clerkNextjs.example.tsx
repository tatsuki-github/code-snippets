/**
 * Clerk を Next.js 16 に組み込む例。1 ファイルにまとめてあるが、実際は下のコメントのファイルに分けて置く。
 *
 * 1) proxy.ts（プロジェクト直下。Next.js 16 で middleware.ts から改名）:
 *      export { clerkProxy as proxy } from './lib/clerkNextjs'
 *      export const config = {
 *        matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)', '/(api|trpc)(.*)'],
 *      }
 *    （config は proxy.ts に直接書く。ビルド時に静的に読まれる）
 * 2) .env.local: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY / CLERK_WEBHOOK_SIGNING_SECRET、
 *    NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in（自前のサインイン ページを使うとき）
 * 3) 管理ルートの権限不足は /403 に書き換えるので、app/403/page.tsx を用意する。
 * 4) Clerk のダッシュボード: 組織（Organizations）を有効にし、Webhook の送信先に https://<ホスト>/api/webhooks/clerk を登録する。
 */
import { ClerkProvider, OrganizationSwitcher, Show, SignInButton, UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';
import type { ReactNode } from 'react';
import { ClerkAuthError, ORG_ADMIN_ROLE, handleClerkWebhook, requireClerkUser, withClerkAuth } from './clerkNextjs';

// --- app/layout.tsx ---
export function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <ClerkProvider>
          <header>
            <Show when="signed-out">
              <SignInButton />
            </Show>
            <Show when="signed-in">
              <OrganizationSwitcher />
              <UserButton />
            </Show>
            {/* 管理者だけにリンクを見せる（見せ方だけ。権限の確認はサーバー側で必ず行う） */}
            <Show when={{ role: ORG_ADMIN_ROLE }}>
              <a href="/admin">管理</a>
            </Show>
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}

// --- app/dashboard/page.tsx（Server Component）---
export async function DashboardPage() {
  const { isAuthenticated, userId, orgId, redirectToSignIn } = await auth();
  if (!isAuthenticated) return redirectToSignIn();
  return <p>{orgId ? `組織 ${orgId} のダッシュボード` : `${userId} の個人ダッシュボード`}</p>;
}

// --- app/api/projects/route.ts（組織のメンバーだけ。データは orgId で絞る）---
export const GET = withClerkAuth({ requireOrg: true }, async (_req, user) => Response.json({ orgId: user.orgId, projects: [] }));

// --- app/api/admin/invoices/route.ts（権限 org:invoices:manage が要る）---
export const POST = withClerkAuth({ permission: 'org:invoices:manage' }, async (req, user) => {
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return Response.json({ error: 'invalid_body' }, { status: 400 });
  return Response.json({ createdBy: user.userId }, { status: 201 });
});

// --- app/projects/actions.ts（'use server' をファイル先頭に書く）---
export async function renameProject(formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  'use server';
  try {
    const user = await requireClerkUser({ role: ORG_ADMIN_ROLE });
    const name = String(formData.get('name') ?? '').trim();
    if (!name || name.length > 100) return { ok: false, error: '名前は 1〜100 文字' };
    console.info('rename', { orgId: user.orgId, by: user.userId });
    return { ok: true };
  } catch (e) {
    if (e instanceof ClerkAuthError) return { ok: false, error: e.message };
    throw e;
  }
}

// --- app/api/webhooks/clerk/route.ts ---
export async function webhookPOST(req: NextRequest): Promise<Response> {
  return handleClerkWebhook(req, {
    'user.created': async (evt) => {
      // 自前の users テーブルに作る（Clerk のユーザー ID を一意キーにして upsert = 冪等）
      console.info('user.created', { id: evt.data.id, email: evt.data.email_addresses[0]?.email_address ? '(あり)' : '(なし)' });
    },
    'user.deleted': async (evt) => {
      console.info('user.deleted', { id: evt.data.id });
    },
    'organizationMembership.created': async (evt) => {
      console.info('membership', { org: evt.data.organization.id, role: evt.data.role });
    },
  });
}
