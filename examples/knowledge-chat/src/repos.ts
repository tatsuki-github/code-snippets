import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'member';

/** ユーザー作成と同じトランザクションでテナントに所属させる(どちらかだけ作られた状態を残さない)。 */
export const userStore = (db: DatabaseSync) =>
  sqliteUserStore<string>(db, {
    defaultRole: 'member', rolePriority: ['admin', 'member'],
    onCreate: (d, userId, tenantId) => void d.prepare('INSERT INTO memberships (user_id, tenant_id) VALUES (?, ?)').run(userId, tenantId),
  });

export const createTenant = (db: DatabaseSync, id: string, name: string) => void db.prepare('INSERT INTO tenants (id, name) VALUES (?, ?)').run(id, name);
export const tenantOfUser = (db: DatabaseSync, userId: number): string | null => (db.prepare('SELECT tenant_id FROM memberships WHERE user_id = ?').get(userId) as { tenant_id: string } | undefined)?.tenant_id ?? null;
