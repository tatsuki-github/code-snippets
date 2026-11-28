/**
 * 使用例: Route Handler（app/api/orgs/[orgId]/projects/route.ts）で型付きクエリを使う。
 * 1. 型を生成する: npx supabase gen types typescript --project-id <ref> --schema public > src/lib/database.types.ts
 *    （package.json に "db:types" として登録し、マイグレーションのたびに実行する）
 * 2. クライアントに Database を渡す: createServerClient<Database>(…) / createBrowserClient<Database>(…)
 * 3. 下のように must / fetchPage でエラーを throw に変え、SupabaseQueryError を HTTP の応答にする。
 * ここでは単独で動くよう supabase-js の createClient に利用者のトークンを付けて作る
 * （Next.js では supabaseClients スニペットの createSupabaseServerClient<Database>() を使う）。
 */
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { SupabaseQueryError, countProjectsByStatus, createProject, listProjects, type TypedSupabaseClient } from './supabaseTypedQueries';

function clientFor(accessToken: string): TypedSupabaseClient {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function toResponse(err: unknown): Response {
  if (err instanceof SupabaseQueryError) {
    if (err.kind === 'unknown') console.error(err); // 想定外だけログに詳細を残す
    return Response.json(err.toJSON(), { status: err.status });
  }
  console.error(err);
  return Response.json({ error: { code: 'internal', status: 500 } }, { status: 500 });
}

export async function GET(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return Response.json({ error: { code: 'unauthorized', status: 401 } }, { status: 401 });
  try {
    const { orgId } = await params;
    const sp = new URL(req.url).searchParams;
    const supabase = clientFor(token);
    const [page, counts] = await Promise.all([
      listProjects(supabase, orgId, {
        page: sp.get('page') ?? undefined,
        pageSize: sp.get('pageSize') ?? undefined,
        status: (sp.get('status') as 'active' | 'archived' | null) ?? undefined,
        search: sp.get('q') ?? undefined,
      }),
      countProjectsByStatus(supabase, orgId),
    ]);
    // page.items の型は select の列から推論される: { id: string; name: string; status: 'active' | 'archived'; created_at: string; updated_at: string }[]
    return Response.json({ ...page, counts });
  } catch (err) {
    return toResponse(err);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return Response.json({ error: { code: 'unauthorized', status: 401 } }, { status: 401 });
  try {
    const { orgId } = await params;
    const body = (await req.json()) as { name?: unknown };
    if (typeof body.name !== 'string' || !body.name.trim()) return Response.json({ error: { code: 'invalid_input', status: 400 } }, { status: 400 });
    const project = await createProject(clientFor(token), { organization_id: orgId, name: body.name.trim() });
    return Response.json(project, { status: 201 });
  } catch (err) {
    return toResponse(err);
  }
}
