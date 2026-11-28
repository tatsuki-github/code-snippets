/**
 * Drizzle ORM（drizzle-orm 0.45 の pg-core）で書く、マルチテナントの業務スキーマの土台。
 * - organizations（テナント）/ users / memberships（所属とロール）/ projects（テナントに属する業務データ）。
 * - 主キーは uuid（gen_random_uuid()。PostgreSQL 13 以上は拡張なしで使える）。時刻は timestamptz。
 * - updated_at は Drizzle の $onUpdate で「Drizzle 経由の update」のときだけ更新する。SQL を直接流す運用もあるなら
 *   DB 側のトリガー（既存スニペット updated_at_trigger）も併用する。
 * - メールアドレスは小文字で保存する（check 制約）。入力側で toLowerCase してから入れる。
 * 置き場所の例: src/db/schema.ts（drizzle.config.ts の schema と合わせる）。
 * 注意: 列やテーブルの名前を変えると drizzle-kit generate が「削除して追加」と判断することがある。生成された SQL を必ず読む。
 */
import { relations, sql } from 'drizzle-orm';
import { check, index, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** 所属のロール。追加はできるが、値の削除・改名は enum の作り直しになるので慎重に。 */
export const membershipRole = pgEnum('membership_role', ['owner', 'admin', 'member']);
export const projectStatus = pgEnum('project_status', ['active', 'archived']);

export const MEMBERSHIP_ROLES = membershipRole.enumValues;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
export type ProjectStatus = (typeof projectStatus.enumValues)[number];

/** 作成・更新日時。テーブルごとに列を作るため、関数で毎回新しい列ビルダーを返す。 */
const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    /** URL に使う識別子（英小文字・数字・ハイフン）。 */
    slug: text('slug').notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('organizations_slug_key').on(t.slug),
    check('organizations_slug_format', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('users_email_key').on(t.email), check('users_email_lowercase', sql`${t.email} = lower(${t.email})`)],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: membershipRole('role').notNull().default('member'),
    ...timestamps(),
  },
  (t) => [
    // 同じテナントに同じ人を二重に所属させない（onConflictDoNothing の対象にもなる）
    unique('memberships_organization_user_key').on(t.organizationId, t.userId),
    // 「自分の所属テナント一覧」を引くための索引（organization_id 側は複合ユニークの先頭列で足りる）
    index('memberships_user_id_idx').on(t.userId),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    status: projectStatus('status').notNull().default('active'),
    /** 作成者が退会しても案件は残す（set null）。 */
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    unique('projects_organization_name_key').on(t.organizationId, t.name),
    // テナント内の一覧（状態で絞り、新しい順）に効く複合索引
    index('projects_organization_status_created_idx').on(t.organizationId, t.status, t.createdAt.desc()),
    // 外部キーの参照元には索引を張る（users の削除時の set null が全表走査にならないように）
    index('projects_created_by_id_idx').on(t.createdById),
  ],
);

export const organizationsRelations = relations(organizations, ({ many }) => ({
  memberships: many(memberships),
  projects: many(projects),
}));

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(memberships),
  createdProjects: many(projects),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  organization: one(organizations, { fields: [memberships.organizationId], references: [organizations.id] }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
}));

export const projectsRelations = relations(projects, ({ one }) => ({
  organization: one(organizations, { fields: [projects.organizationId], references: [organizations.id] }),
  createdBy: one(users, { fields: [projects.createdById], references: [users.id] }),
}));

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Membership = typeof memberships.$inferSelect;
export type NewMembership = typeof memberships.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
