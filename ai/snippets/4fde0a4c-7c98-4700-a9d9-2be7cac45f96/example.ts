/**
 * 使用例: Next.js の Route Handler（app/api/orgs/[orgId]/projects/route.ts）でテナントを確かめてから操作する。
 * ファイル配置の例: src/db/schema.ts（drizzleSchema.ts）、src/db/client.ts（drizzleClient.ts）、src/db/projects.ts（tenantRepository.ts）。
 * route.ts には `export { GET, POST } from '@/server/projectsRoute'` のように再エクスポートしてもよい。
 * 認証は案件の仕組み（Auth.js / Clerk / Supabase Auth など）で userId を得る部分を差し替える。
 * 環境変数: DATABASE_URL（必須）、DATABASE_POOL_MAX、DATABASE_SSL_MODE（disable / require / verify-full）、DATABASE_CA_PEM。
 */
import { eq, sql } from 'drizzle-orm';
import { ZodError } from 'zod';
import { getDb, withTransaction } from './drizzleClient';
import { projects } from './drizzleSchema';
import { ConflictError, ForbiddenError, NotFoundError, createProjectRepository, resolveTenantContext } from './tenantRepository';

export const runtime = 'nodejs'; // pg は Node.js ランタイムが必要（Edge では動かない）

/** 案件の認証に置き換える。未ログインなら null。 */
async function currentUserId(_req: Request): Promise<string | null> {
  return null;
}

function toResponse(err: unknown): Response {
  if (err instanceof ZodError) return Response.json({ error: { code: 'invalid_input', issues: err.issues } }, { status: 400 });
  if (err instanceof ForbiddenError) return Response.json({ error: { code: 'forbidden', message: err.message } }, { status: 403 });
  if (err instanceof NotFoundError) return Response.json({ error: { code: 'not_found', message: err.message } }, { status: 404 });
  if (err instanceof ConflictError) return Response.json({ error: { code: 'conflict', message: err.message } }, { status: 409 });
  console.error(err);
  return Response.json({ error: { code: 'internal', message: 'サーバーでエラーが発生しました' } }, { status: 500 });
}

type Ctx = { params: Promise<{ orgId: string }> };

export async function GET(req: Request, { params }: Ctx): Promise<Response> {
  try {
    const userId = await currentUserId(req);
    if (!userId) return Response.json({ error: { code: 'unauthorized' } }, { status: 401 });
    const db = getDb();
    const ctx = await resolveTenantContext(db, { organizationId: (await params).orgId, userId });
    const url = new URL(req.url);
    const page = await createProjectRepository(db, ctx).list({
      status: (url.searchParams.get('status') as 'active' | 'archived' | null) ?? undefined,
      limit: Number(url.searchParams.get('limit') ?? 20),
      offset: Number(url.searchParams.get('offset') ?? 0),
    });
    return Response.json(page);
  } catch (err) {
    return toResponse(err);
  }
}

export async function POST(req: Request, { params }: Ctx): Promise<Response> {
  try {
    const userId = await currentUserId(req);
    if (!userId) return Response.json({ error: { code: 'unauthorized' } }, { status: 401 });
    const db = getDb();
    const ctx = await resolveTenantContext(db, { organizationId: (await params).orgId, userId });
    const project = await createProjectRepository(db, ctx).create(await req.json());
    return Response.json(project, { status: 201 });
  } catch (err) {
    return toResponse(err);
  }
}

/** 直列化レベルのトランザクション。競合したら withTransaction が自動で再試行する。 */
export async function archiveIfEmpty(organizationId: string): Promise<number> {
  return withTransaction(
    getDb(),
    async (tx) => {
      const rows = await tx
        .update(projects)
        .set({ status: 'archived' })
        .where(sql`${projects.organizationId} = ${organizationId} and ${projects.description} is null`)
        .returning({ id: projects.id });
      await tx.select().from(projects).where(eq(projects.organizationId, organizationId)).limit(1);
      return rows.length;
    },
    { isolationLevel: 'serializable', maxAttempts: 4 },
  );
}
