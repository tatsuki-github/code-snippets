/**
 * 開発・検証環境の初期データを入れる、何度実行しても同じ結果になる（冪等な）シード。
 * - organizations は slug、users は email、projects は (organization_id, name) を一意キーにして onConflictDoUpdate。
 * - memberships は (organization_id, user_id) で onConflictDoNothing（既存のロールは上書きしない）。
 * - すべてを 1 トランザクションで入れる（途中で失敗したら何も残さない）。
 * - 本番では既定で実行を拒否する（allowProduction: true のときだけ）。実在の個人情報をシードに書かない。
 */
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './drizzleSchema';
import { memberships, organizations, projects, users } from './drizzleSchema';

export const SeedData = z.object({
  organizations: z
    .array(
      z.object({
        slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug は英小文字・数字・ハイフン'),
        name: z.string().min(1),
        members: z.array(z.object({ email: z.email(), role: z.enum(schema.MEMBERSHIP_ROLES).default('member') })).default([]),
        projects: z.array(z.object({ name: z.string().min(1).max(120), description: z.string().nullish() })).default([]),
      }),
    )
    .default([]),
  users: z.array(z.object({ email: z.email().transform((e) => e.toLowerCase()), displayName: z.string().nullish() })).default([]),
});
export type SeedDataInput = z.input<typeof SeedData>;

export interface SeedResult {
  organizations: number;
  users: number;
  memberships: number;
  projects: number;
}

export async function seed(
  db: NodePgDatabase<typeof schema>,
  input: SeedDataInput,
  options: { env?: string; allowProduction?: boolean } = {},
): Promise<SeedResult> {
  const env = options.env ?? process.env.NODE_ENV;
  if (env === 'production' && !options.allowProduction) throw new Error('本番環境ではシードを実行しません（allowProduction: true で明示する）');
  const data = SeedData.parse(input);

  return db.transaction(async (tx) => {
    const result: SeedResult = { organizations: 0, users: 0, memberships: 0, projects: 0 };
    const userIds = new Map<string, string>();
    for (const u of data.users) {
      const [row] = await tx
        .insert(users)
        .values({ email: u.email, displayName: u.displayName ?? null })
        // excluded は「入れようとした値」。表示名だけ最新にする
        .onConflictDoUpdate({ target: users.email, set: { displayName: sql`excluded.display_name`, updatedAt: sql`now()` } })
        .returning({ id: users.id });
      userIds.set(u.email, row!.id);
      result.users++;
    }

    for (const o of data.organizations) {
      const [org] = await tx
        .insert(organizations)
        .values({ slug: o.slug, name: o.name })
        .onConflictDoUpdate({ target: organizations.slug, set: { name: sql`excluded.name`, updatedAt: sql`now()` } })
        .returning({ id: organizations.id });
      result.organizations++;

      for (const m of o.members) {
        const userId = userIds.get(m.email.toLowerCase());
        if (!userId) throw new Error(`members の ${m.email} が users にありません`);
        const inserted = await tx
          .insert(memberships)
          .values({ organizationId: org!.id, userId, role: m.role })
          .onConflictDoNothing({ target: [memberships.organizationId, memberships.userId] })
          .returning({ id: memberships.id });
        result.memberships += inserted.length;
      }

      for (const p of o.projects) {
        await tx
          .insert(projects)
          .values({ organizationId: org!.id, name: p.name, description: p.description ?? null })
          .onConflictDoUpdate({
            target: [projects.organizationId, projects.name],
            set: { description: sql`excluded.description`, updatedAt: sql`now()` },
          });
        result.projects++;
      }
    }
    return result;
  });
}
