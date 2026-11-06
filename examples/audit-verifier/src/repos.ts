import type { DatabaseSync } from 'node:sqlite';
import type { User, UserStore } from './lib/authApi';
import { transaction } from './lib/sqliteDb';
import type { Principal } from './service';

export type Role = 'staff' | 'reviewer' | 'authority' | 'qc' | 'admin';
type UserRow = { id: number; email: string; password_hash: string; role: Role | null };
const USER_SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY r.id LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;
const toUser = (r: UserRow): User => ({ id: String(r.id), email: r.email, passwordHash: r.password_hash, role: r.role ?? 'staff' });

export function userStore(db: DatabaseSync): UserStore & { createUser(o: { email: string; passwordHash: string; role: Role; tenantId: string; qualified?: boolean }): User | 'email_taken' } {
  const create = (o: { email: string; passwordHash: string; role: Role; tenantId: string; qualified?: boolean }): User | 'email_taken' => {
    try {
      return transaction(db, () => {
        const r = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(o.email, o.passwordHash);
        const id = Number(r.lastInsertRowid);
        db.prepare('INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?').run(id, o.role);
        db.prepare('INSERT OR IGNORE INTO tenants (id, name) VALUES (?, ?)').run(o.tenantId, o.tenantId);
        db.prepare('INSERT INTO user_tenants (user_id, tenant_id, qualified) VALUES (?, ?, ?)').run(id, o.tenantId, o.qualified ? 1 : 0);
        return toUser(db.prepare(`${USER_SQL} AND u.id = ?`).get(id) as UserRow);
      });
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) return 'email_taken';
      throw e;
    }
  };
  return {
    async findByEmail(email) { const r = db.prepare(`${USER_SQL} AND u.email = ?`).get(email) as UserRow | undefined; return r ? toUser(r) : null; },
    async findById(id) { const r = db.prepare(`${USER_SQL} AND u.id = ?`).get(Number(id)) as UserRow | undefined; return r ? toUser(r) : null; },
    async create(u) { return create({ email: u.email, passwordHash: u.passwordHash, role: u.role as Role, tenantId: 'default' }); },
    createUser: create,
  };
}

/** テナントとレビュー資格は、トークンではなく毎回 DB から引く（異動・資格失効が即時に効く）。 */
export function principalOf(db: DatabaseSync, user: { id: string; email: string; role: string }): Principal | null {
  const r = db.prepare('SELECT tenant_id, qualified FROM user_tenants WHERE user_id = ?').get(Number(user.id)) as { tenant_id: string; qualified: number } | undefined;
  return r ? { userId: Number(user.id), email: user.email, role: user.role, tenantId: r.tenant_id, qualified: r.qualified === 1 } : null;
}
