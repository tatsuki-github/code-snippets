import type { DatabaseSync } from 'node:sqlite';
import type { User, UserStore } from './lib/authApi';
import { transaction } from './lib/sqliteDb';
import { sqliteRepository } from './lib/sqliteRepository';
import type { Entity } from './lib/crudResource';

export type Role = 'admin' | 'operator';
export type Client = Entity & { code: string; name: string; closingDay: number; roundUnitMin: number; breakMinutes: number; breakAfterMin: number; legalHolidayWeekday: number };
export const clientRepo = (db: DatabaseSync) =>
  sqliteRepository<Client>(db, {
    table: 'clients',
    columns: { code: 'code', name: 'name', closingDay: 'closing_day', roundUnitMin: 'round_unit_min', breakMinutes: 'break_minutes', breakAfterMin: 'break_after_min', legalHolidayWeekday: 'legal_holiday_weekday' },
    searchColumns: ['code', 'name'],
    messages: { unique: 'この顧問先コードは既に使われています', foreignKey: '社員のいる顧問先は削除できません' },
  });

type UserRow = { id: number; email: string; password_hash: string; role: Role | null };
const USER_SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY CASE r.name WHEN 'admin' THEN 0 ELSE 1 END LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;
const toUser = (r: UserRow): User => ({ id: String(r.id), email: r.email, passwordHash: r.password_hash, role: r.role ?? 'operator' });

export function userStore(db: DatabaseSync): UserStore & { createWithRole(email: string, hash: string, role: Role): User | 'email_taken' } {
  const create = (email: string, passwordHash: string, role: string): User | 'email_taken' => {
    try {
      return transaction(db, () => {
        const r = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, passwordHash);
        db.prepare('INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?').run(Number(r.lastInsertRowid), role);
        return toUser(db.prepare(`${USER_SQL} AND u.id = ?`).get(Number(r.lastInsertRowid)) as UserRow);
      });
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) return 'email_taken';
      throw e;
    }
  };
  return {
    async findByEmail(email) { const r = db.prepare(`${USER_SQL} AND u.email = ?`).get(email) as UserRow | undefined; return r ? toUser(r) : null; },
    async findById(id) { const r = db.prepare(`${USER_SQL} AND u.id = ?`).get(Number(id)) as UserRow | undefined; return r ? toUser(r) : null; },
    async create(u) { return create(u.email, u.passwordHash, u.role); },
    createWithRole: create,
  };
}
