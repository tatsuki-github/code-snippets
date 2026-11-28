import { describe, it, expect } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from './drizzleSchema';
import { memberships, organizations, projects, users } from './drizzleSchema';

const db = drizzle.mock({ schema });

describe('drizzleSchema', () => {
  it('外部キーの onDelete がテナント削除で連鎖・作成者の削除で null になる', () => {
    const fk = (t: Parameters<typeof getTableConfig>[0]) =>
      getTableConfig(t).foreignKeys.map((f) => {
        const r = f.reference();
        return { cols: r.columns.map((c) => c.name).join(','), to: getTableConfig(r.foreignTable).name, onDelete: f.onDelete };
      });
    expect(fk(memberships)).toEqual(
      expect.arrayContaining([
        { cols: 'organization_id', to: 'organizations', onDelete: 'cascade' },
        { cols: 'user_id', to: 'users', onDelete: 'cascade' },
      ]),
    );
    expect(fk(projects)).toEqual(
      expect.arrayContaining([
        { cols: 'organization_id', to: 'organizations', onDelete: 'cascade' },
        { cols: 'created_by_id', to: 'users', onDelete: 'set null' },
      ]),
    );
  });

  it('複合ユニークと索引を持つ', () => {
    const m = getTableConfig(memberships);
    expect(m.uniqueConstraints.map((u) => [u.getName(), u.columns.map((c) => c.name)])).toEqual([
      ['memberships_organization_user_key', ['organization_id', 'user_id']],
    ]);
    expect(m.indexes.map((i) => i.config.name)).toContain('memberships_user_id_idx');
    const p = getTableConfig(projects);
    expect(p.uniqueConstraints[0]!.columns.map((c) => c.name)).toEqual(['organization_id', 'name']);
    expect(p.indexes.map((i) => i.config.name)).toEqual(['projects_organization_status_created_idx', 'projects_created_by_id_idx']);
    expect(getTableConfig(users).checks.map((c) => c.name)).toContain('users_email_lowercase');
    expect(getTableConfig(organizations).indexes[0]!.config.unique).toBe(true);
  });

  it('uuid 主キーと timestamptz・enum の既定値', () => {
    const cols = Object.fromEntries(getTableConfig(projects).columns.map((c) => [c.name, c]));
    expect(cols.id!.getSQLType()).toBe('uuid');
    expect(cols.id!.primary).toBe(true);
    expect(cols.created_at!.getSQLType()).toBe('timestamp with time zone');
    expect(cols.status!.default).toBe('active');
    expect(schema.MEMBERSHIP_ROLES).toEqual(['owner', 'admin', 'member']);
  });

  it('updated_at は update のたびに新しい日時になる（$onUpdate）', () => {
    const q = db.update(projects).set({ name: '新しい名前' }).where(eq(projects.id, 'p1')).toSQL();
    expect(q.sql).toContain('"updated_at" = $2');
    // timestamptz の列は Date を ISO 文字列にして渡す
    expect(Number.isNaN(Date.parse(String(q.params[1])))).toBe(false);
  });

  it('テナントで絞るクエリを組み立てられる', () => {
    const q = db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.organizationId, 'org-1'), eq(projects.status, 'active')))
      .toSQL();
    expect(q.sql).toBe('select "id" from "projects" where ("projects"."organization_id" = $1 and "projects"."status" = $2)');
    expect(q.params).toEqual(['org-1', 'active']);
  });
});
