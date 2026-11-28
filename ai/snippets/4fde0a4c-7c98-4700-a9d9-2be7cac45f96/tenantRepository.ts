/**
 * テナント（organization）で必ず絞るリポジトリの例（Drizzle + drizzleSchema の projects）。
 * - 入口で resolveTenantContext により「その利用者がそのテナントに所属しているか・ロールは何か」を DB で確かめる。
 *   organizationId はクライアントから来る値なので、所属の確認なしに使わない。
 * - リポジトリのすべての where に organization_id を入れる（id だけで引かない＝他テナントの行に触れない）。
 * - 書き込みの権限: 作成・更新は member 以上、アーカイブ・削除は admin 以上。
 * - 一覧は limit/offset（offset の上限あり）。深いページが必要なら keyset ページング（既存スニペット keyset_pagination）にする。
 * Postgres の RLS を併用する場合も、アプリ側のこの絞り込みは残す（多層防御）。
 */
import { and, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './drizzleClient';
import { uniqueViolation } from './drizzleClient';
import { memberships, projects, type MembershipRole, type Project, type ProjectStatus } from './drizzleSchema';

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = 'このテナントの操作は許可されていません') {
    super(message);
    this.name = 'ForbiddenError';
  }
}
export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = '対象が見つかりません') {
    super(message);
    this.name = 'NotFoundError';
  }
}
export class ConflictError extends Error {
  readonly status = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export interface TenantContext {
  organizationId: string;
  userId: string;
  role: MembershipRole;
}

const Uuid = z.uuid('ID の形式が不正です');
const RANK: Record<MembershipRole, number> = { member: 1, admin: 2, owner: 3 };

export function hasRole(ctx: TenantContext, required: MembershipRole): boolean {
  return RANK[ctx.role] >= RANK[required];
}
function requireRole(ctx: TenantContext, required: MembershipRole): void {
  if (!hasRole(ctx, required)) throw new ForbiddenError(`この操作には ${required} 以上のロールが必要です`);
}

/** 認証済みの userId と、要求の organizationId から TenantContext を作る。所属がなければ ForbiddenError。 */
export async function resolveTenantContext(db: Db, input: { organizationId: string; userId: string }): Promise<TenantContext> {
  const organizationId = Uuid.parse(input.organizationId);
  const userId = Uuid.parse(input.userId);
  const [row] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.userId, userId)))
    .limit(1);
  // 所属していないテナントは「存在しない」と区別せず 403 にする（テナントの存在を漏らさない）
  if (!row) throw new ForbiddenError();
  return { organizationId, userId, role: row.role };
}

export const CreateProjectInput = z.object({
  name: z.string().trim().min(1, '名前を入力してください').max(120),
  description: z.string().trim().max(2000).nullish(),
});
export const UpdateProjectInput = CreateProjectInput.partial().refine((v) => Object.keys(v).length > 0, '変更する項目がありません');
export const ListProjectsInput = z.object({
  status: z.enum(['active', 'archived']).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).max(10_000).default(0),
});

export interface ProjectPage {
  items: Project[];
  total: number;
  limit: number;
  offset: number;
}

export function createProjectRepository(db: Db, ctx: TenantContext) {
  const inTenant = (...conds: Parameters<typeof and>) => and(eq(projects.organizationId, ctx.organizationId), ...conds);

  return {
    async list(input: z.input<typeof ListProjectsInput> = {}): Promise<ProjectPage> {
      const { status, limit, offset } = ListProjectsInput.parse(input);
      const where = inTenant(status ? eq(projects.status, status) : undefined);
      const [items, [totalRow]] = await Promise.all([
        db.select().from(projects).where(where).orderBy(desc(projects.createdAt), desc(projects.id)).limit(limit).offset(offset),
        db.select({ n: count() }).from(projects).where(where),
      ]);
      return { items, total: totalRow?.n ?? 0, limit, offset };
    },

    async get(id: string): Promise<Project> {
      const [row] = await db.select().from(projects).where(inTenant(eq(projects.id, Uuid.parse(id)))).limit(1);
      if (!row) throw new NotFoundError();
      return row;
    },

    async create(input: z.input<typeof CreateProjectInput>): Promise<Project> {
      requireRole(ctx, 'member');
      const v = CreateProjectInput.parse(input);
      try {
        const [row] = await db
          .insert(projects)
          // organizationId と作成者はサーバーの値で固定する（入力から受け取らない）
          .values({ name: v.name, description: v.description ?? null, organizationId: ctx.organizationId, createdById: ctx.userId })
          .returning();
        return row!;
      } catch (err) {
        if (uniqueViolation(err)) throw new ConflictError('同じ名前の案件がすでにあります');
        throw err;
      }
    },

    async update(id: string, input: z.input<typeof UpdateProjectInput>): Promise<Project> {
      requireRole(ctx, 'member');
      const v = UpdateProjectInput.parse(input);
      try {
        const [row] = await db
          .update(projects)
          .set({ ...(v.name !== undefined ? { name: v.name } : {}), ...(v.description !== undefined ? { description: v.description } : {}) })
          .where(inTenant(eq(projects.id, Uuid.parse(id))))
          .returning();
        if (!row) throw new NotFoundError();
        return row;
      } catch (err) {
        if (uniqueViolation(err)) throw new ConflictError('同じ名前の案件がすでにあります');
        throw err;
      }
    },

    async setStatus(id: string, status: ProjectStatus): Promise<Project> {
      requireRole(ctx, 'admin');
      const [row] = await db
        .update(projects)
        .set({ status: z.enum(['active', 'archived']).parse(status) })
        .where(inTenant(eq(projects.id, Uuid.parse(id))))
        .returning();
      if (!row) throw new NotFoundError();
      return row;
    },

    async remove(id: string): Promise<void> {
      requireRole(ctx, 'admin');
      const deleted = await db.delete(projects).where(inTenant(eq(projects.id, Uuid.parse(id)))).returning({ id: projects.id });
      if (deleted.length === 0) throw new NotFoundError();
    },
  };
}
export type ProjectRepository = ReturnType<typeof createProjectRepository>;
