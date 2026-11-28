/**
 * Clerk（@clerk/nextjs 7 系 = Clerk Core 3）を Next.js 16 に組み込む。
 * - proxy.ts（Next.js 16 で middleware.ts から改名）: clerkMiddleware + createRouteMatcher で公開・保護・管理者のルートを分ける。
 *   API は未ログインで 401 / 権限不足で 403 の JSON、画面はサインインへリダイレクト / 403 ページへ。
 * - Route Handler / Server Action: auth() でユーザーと組織・ロールを確認する（requireClerkUser / requireOrgRole / withClerkAuth）。
 *   proxy で守っていても、データに触る処理の中で必ず確かめる（proxy の matcher から漏れた経路の対策）。
 * - Webhook: @clerk/nextjs/webhooks の verifyWebhook で署名（svix 形式のヘッダー）を検証し、イベントの種類ごとに処理する。
 * 環境変数: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY、CLERK_SECRET_KEY、CLERK_WEBHOOK_SIGNING_SECRET（Webhook を使うとき）。
 * 注意: Core 3 で <SignedIn> / <SignedOut> / <Protect> は削除され <Show when="signed-in"> などに置き換わった。
 *   組織のロールは 'org:admin' のように org: 付き。組織を有効にしていないと orgId は常に undefined。
 *   自作の JWT / パスワードのハッシュのスニペットとは別物で、認証そのものを Clerk（外部サービス・有料プランあり）に任せる。
 */
import { auth, clerkMiddleware, createRouteMatcher, type ClerkMiddlewareAuth } from '@clerk/nextjs/server';
import { verifyWebhook, type WebhookEvent } from '@clerk/nextjs/webhooks';
import { NextResponse, type NextRequest } from 'next/server';

/** 組織の管理者ロール（Clerk の既定。カスタム ロールを作ったら合わせる）。 */
export const ORG_ADMIN_ROLE = 'org:admin';

/** ログインなしで見られるルート。Webhook の受け口は必ず公開にする（署名で守る）。 */
export const isPublicRoute = createRouteMatcher(['/', '/sign-in(.*)', '/sign-up(.*)', '/api/webhooks/clerk', '/api/health']);
/** 組織の管理者だけのルート。 */
export const isAdminRoute = createRouteMatcher(['/admin(.*)', '/api/admin(.*)']);
/** JSON を返すルート（リダイレクトでなく 401 / 403 を返す）。 */
export const isApiRoute = createRouteMatcher(['/api(.*)', '/trpc(.*)']);

const jsonError = (status: 401 | 403, error: string) => NextResponse.json({ error }, { status });

/** proxy の本体（テストできるように関数として出しておく）。何も返さなければそのまま通す。 */
export async function clerkProxyHandler(authFn: ClerkMiddlewareAuth, req: NextRequest): Promise<Response | undefined> {
  if (isPublicRoute(req)) return undefined;
  const api = isApiRoute(req);
  const a = await authFn();
  if (!a.isAuthenticated) {
    if (api) return jsonError(401, 'unauthorized');
    return a.redirectToSignIn({ returnBackUrl: req.url });
  }
  if (isAdminRoute(req)) {
    // 組織を選んでいない（個人のセッション）なら管理者ではない
    if (!a.orgId || !a.has({ role: ORG_ADMIN_ROLE })) {
      return api ? jsonError(403, 'forbidden') : NextResponse.rewrite(new URL('/403', req.url), { status: 403 });
    }
  }
  return undefined;
}

/** proxy.ts で `export const proxy = clerkProxy` とする。 */
export const clerkProxy = clerkMiddleware(clerkProxyHandler);

/**
 * proxy.ts の matcher（Clerk の推奨。静的ファイルを除き、API は常に通す）。
 * Next.js はビルド時に config を静的に読むため、この値は proxy.ts の中に直接書く（import した値は使えない）。
 */
export const CLERK_PROXY_MATCHER = ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)', '/(api|trpc)(.*)'];

export class ClerkAuthError extends Error {
  constructor(readonly status: 401 | 403, message = status === 401 ? 'ログインが必要です' : '権限がありません') {
    super(message);
    this.name = 'ClerkAuthError';
  }
}

export interface ClerkUser {
  userId: string;
  orgId: string | null;
  orgRole: string | null;
  orgSlug: string | null;
}

export interface ClerkRequirement {
  /** 組織の選択が要る（B2B で、データを組織ごとに分けるとき）。 */
  requireOrg?: boolean;
  /** 組織のロール（例: 'org:admin'）。 */
  role?: string;
  /** 組織の権限（例: 'org:invoices:manage'）。ロールより細かく分けるならこちら。 */
  permission?: string;
}

/** ログイン中のユーザーを返す。未ログインは 401、要件を満たさなければ 403（ClerkAuthError）。 */
export async function requireClerkUser(req: ClerkRequirement = {}): Promise<ClerkUser> {
  const a = await auth();
  if (!a.isAuthenticated) throw new ClerkAuthError(401);
  if ((req.requireOrg || req.role || req.permission) && !a.orgId) throw new ClerkAuthError(403, '組織を選択してください');
  if (req.role && !a.has({ role: req.role })) throw new ClerkAuthError(403);
  if (req.permission && !a.has({ permission: req.permission })) throw new ClerkAuthError(403);
  return { userId: a.userId, orgId: a.orgId ?? null, orgRole: a.orgRole ?? null, orgSlug: a.orgSlug ?? null };
}

/** 組織のロールを要求する（requireClerkUser の短縮）。 */
export const requireOrgRole = (role: string) => requireClerkUser({ role });

/** Route Handler を包み、未ログインは 401、権限不足は 403 の JSON にする。 */
export function withClerkAuth<C>(requirement: ClerkRequirement, handler: (req: Request, user: ClerkUser, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    let user: ClerkUser;
    try {
      user = await requireClerkUser(requirement);
    } catch (e) {
      if (e instanceof ClerkAuthError) return Response.json({ error: e.status === 401 ? 'unauthorized' : 'forbidden', message: e.message }, { status: e.status });
      throw e;
    }
    return handler(req, user, ctx);
  };
}

/** type が T のイベント（Clerk の型は 'user.created' | 'user.updated' のように複数の type を 1 つにまとめているので、分配して取り出す）。 */
type EventOf<T extends WebhookEvent['type'], E = WebhookEvent> = E extends { type: infer U } ? (T extends U ? E : never) : never;
export type ClerkWebhookHandlers = { [T in WebhookEvent['type']]?: (event: EventOf<T>) => Promise<void> | void };

export interface ClerkWebhookOptions {
  /** 既定は環境変数 CLERK_WEBHOOK_SIGNING_SECRET。 */
  signingSecret?: string;
  /** 処理済みのイベント（svix-id）なら true（再送を捨てる）。 */
  alreadyProcessed?: (eventId: string) => Promise<boolean>;
  /** 処理に成功したイベントを記録する（失敗したものは記録しないので、再送で再び処理される）。 */
  markProcessed?: (eventId: string) => Promise<void>;
}

/**
 * Clerk の Webhook を受ける（app/api/webhooks/clerk/route.ts の POST）。
 * 署名が不正なら 400、処理の失敗は 500（Clerk が再送する）、処理しない種類は 200 で受け流す。
 * 処理は冪等にする（再送・順不同で届く）。重い処理はキューに積んで早く 200 を返す。
 */
export async function handleClerkWebhook(req: NextRequest, handlers: ClerkWebhookHandlers, o: ClerkWebhookOptions = {}): Promise<Response> {
  let event: WebhookEvent;
  try {
    event = await verifyWebhook(req, o.signingSecret ? { signingSecret: o.signingSecret } : undefined);
  } catch {
    return Response.json({ error: 'invalid_signature' }, { status: 400 });
  }
  const handler = handlers[event.type] as ((e: WebhookEvent) => Promise<void> | void) | undefined;
  if (!handler) return Response.json({ received: true, handled: false });
  const id = req.headers.get('svix-id') ?? '';
  if (o.alreadyProcessed && id && (await o.alreadyProcessed(id))) return Response.json({ received: true, duplicate: true });
  try {
    await handler(event);
    if (o.markProcessed && id) await o.markProcessed(id);
  } catch (e) {
    console.error('[clerk-webhook] 処理に失敗', { type: event.type, id, error: e instanceof Error ? e.message : String(e) });
    return Response.json({ error: 'handler_failed' }, { status: 500 });
  }
  return Response.json({ received: true, handled: true });
}
