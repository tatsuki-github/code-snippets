import type { DatabaseSync } from 'node:sqlite';
import type { ListQuery, Repository } from './lib/crudResource';
import type { User, UserStore, Role } from './lib/authApi';
import { transaction } from './db';
import { HttpError } from './lib/httpApp';

export type Customer = { id: string; version: number; name: string; email: string; invoiceRegNumber: string | null };
type CustomerRow = { id: number; version: number; name: string; email: string; invoice_reg_number: string | null };
const toCustomer = (r: CustomerRow): Customer => ({ id: String(r.id), version: r.version, name: r.name, email: r.email, invoiceRegNumber: r.invoice_reg_number });
const COLUMNS: Record<string, string> = { name: 'name', email: 'email', invoiceRegNumber: 'invoice_reg_number', version: 'version' };

export function customerRepo(db: DatabaseSync): Repository<Customer> {
  return {
    async list({ limit, offset, sort, filter }: ListQuery) {
      const where = Object.keys(filter).map((k) => `${COLUMNS[k]} = ?`); // 列名は filterable の許可リスト経由のみ
      const order = sort ? `ORDER BY ${COLUMNS[sort.field]} ${sort.desc ? 'DESC' : 'ASC'}, id` : 'ORDER BY id';
      const sql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
      const args = Object.values(filter);
      const total = (db.prepare(`SELECT count(*) AS n FROM customers${sql}`).get(...args) as { n: number }).n;
      const items = (db.prepare(`SELECT * FROM customers${sql} ${order} LIMIT ? OFFSET ?`).all(...args, limit, offset) as CustomerRow[]).map(toCustomer);
      return { items, total };
    },
    async get(id) {
      const r = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(id)) as CustomerRow | undefined;
      return r ? toCustomer(r) : null;
    },
    async create(d) {
      try {
        const r = db.prepare('INSERT INTO customers (name, email, invoice_reg_number) VALUES (?, ?, ?)').run(d.name, d.email, d.invoiceRegNumber ?? null);
        return toCustomer(db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(r.lastInsertRowid)) as CustomerRow);
      } catch (e) {
        if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'このメールアドレスの顧客は既に登録されています', 'email_taken');
        throw e;
      }
    },
    async update(id, d, expectedVersion) {
      // version 照合と更新を 1 文で行う（楽観ロック）。0 行なら「存在しない」か「競合」
      const cur = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(id)) as CustomerRow | undefined;
      if (!cur) return null;
      const next = { name: d.name ?? cur.name, email: d.email ?? cur.email, reg: d.invoiceRegNumber === undefined ? cur.invoice_reg_number : d.invoiceRegNumber };
      let r;
      try {
        r = db.prepare('UPDATE customers SET name = ?, email = ?, invoice_reg_number = ?, version = version + 1 WHERE id = ? AND version = ?').run(next.name, next.email, next.reg, Number(id), expectedVersion);
      } catch (e) {
        if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'このメールアドレスの顧客は既に登録されています', 'email_taken');
        throw e;
      }
      if (r.changes === 0) return 'conflict';
      return toCustomer(db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(id)) as CustomerRow);
    },
    async delete(id) {
      try {
        return db.prepare('DELETE FROM customers WHERE id = ?').run(Number(id)).changes > 0;
      } catch (e) {
        if (/FOREIGN KEY/.test((e as Error).message)) throw new HttpError(409, '請求書のある顧客は削除できません', 'customer_in_use');
        throw e;
      }
    },
  };
}

type UserRow = { id: number; email: string; password_hash: string; role: Role | null };
const USER_SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY r.name = 'admin' DESC LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;
const toUser = (r: UserRow): User => ({ id: String(r.id), email: r.email, passwordHash: r.password_hash, role: r.role ?? 'member' });

export function userStore(db: DatabaseSync): UserStore & { createWithRole(email: string, hash: string, role: Role): User | 'email_taken' } {
  const create = (email: string, passwordHash: string, role: Role): User | 'email_taken' => {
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
    async findByEmail(email) {
      const r = db.prepare(`${USER_SQL} AND u.email = ?`).get(email) as UserRow | undefined;
      return r ? toUser(r) : null;
    },
    async findById(id) {
      const r = db.prepare(`${USER_SQL} AND u.id = ?`).get(Number(id)) as UserRow | undefined;
      return r ? toUser(r) : null;
    },
    async create(u) {
      return create(u.email, u.passwordHash, u.role);
    },
    createWithRole: create,
  };
}
