/**
 * 使用例: スキーマを src/db/schema.ts に置き、drizzle.config.ts をルートに置く。
 *   npx drizzle-kit generate --name init   # drizzle/0000_init.sql と drizzle/meta/ ができる
 *   npx drizzle-kit migrate                # DATABASE_URL の DB に適用
 * 以下はスキーマの型と relations を使ったクエリの書き方（db は drizzleClient の getDb() などで作る）。
 */
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './drizzleSchema';
import { memberships, projects, type NewProject, type Project } from './drizzleSchema';

type Db = NodePgDatabase<typeof schema>;

/** テナント内の有効な案件を新しい順に（索引 projects_organization_status_created_idx が効く）。 */
export async function listActiveProjects(db: Db, organizationId: string): Promise<Project[]> {
  return db
    .select()
    .from(projects)
    .where(and(eq(projects.organizationId, organizationId), eq(projects.status, 'active')))
    .orderBy(desc(projects.createdAt))
    .limit(50);
}

/** relations を使って、利用者の所属テナントとロールをまとめて取る。 */
export async function listMyOrganizations(db: Db, userId: string) {
  return db.query.memberships.findMany({
    where: eq(memberships.userId, userId),
    columns: { role: true },
    with: { organization: { columns: { id: true, name: true, slug: true } } },
  });
}

export async function createProject(db: Db, input: NewProject): Promise<Project> {
  const [row] = await db.insert(projects).values(input).returning();
  return row!;
}
