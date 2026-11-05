import type { DatabaseSync } from 'node:sqlite';
import type { User, UserStore } from './lib/authApi';
import { transaction } from './lib/sqliteDb';
import { sqliteRepository } from './lib/sqliteRepository';
import type { Entity } from './lib/crudResource';
import { HttpError } from './lib/httpApp';
import { parsePhone } from './lib/jpPhone';
import { halfKanaToFull, hiraganaToKatakana, toHalfWidthAscii } from './lib/kana';
import { normalizeEmail, isValidEmail } from './lib/email';

export type Role = 'owner' | 'manager' | 'staff';
export const ROLES: readonly Role[] = ['owner', 'manager', 'staff'];

/** 保存用: 全角カナへ統一（検索・重複判定のため）。 */
export const normalizeKana = (s: string) => hiraganaToKatakana(halfKanaToFull(s.normalize('NFKC'))).replace(/\s+/g, '');

export function normalizeCustomerInput(d: Record<string, unknown>): Record<string, unknown> {
  const out = { ...d };
  if (typeof out.phone === 'string') {
    const p = parsePhone(toHalfWidthAscii(out.phone));
    if (!p) throw new HttpError(422, '電話番号の形式が正しくありません', 'validation_error', [{ path: 'phone', message: '電話番号の形式が正しくありません' }]);
    out.phone = p.digits;
  }
  if (typeof out.kana === 'string') out.kana = normalizeKana(out.kana);
  if (typeof out.email === 'string') {
    out.email = normalizeEmail(out.email);
    if (!isValidEmail(out.email as string)) throw new HttpError(422, 'メールアドレスの形式が正しくありません', 'validation_error', [{ path: 'email', message: 'メールアドレスの形式が正しくありません' }]);
  }
  return out;
}

export type Customer = Entity & { name: string; kana: string; phone: string; email: string | null; note: string };
export const customerRepo = (db: DatabaseSync) =>
  sqliteRepository<Customer>(db, {
    table: 'customers',
    columns: { name: 'name', kana: 'kana', phone: 'phone', email: 'email', note: 'note' },
    normalize: normalizeCustomerInput,
    searchColumns: ['name', 'kana', 'phone', 'email'],
    defaultOrder: 'id DESC',
    messages: { unique: 'この電話番号の顧客は既に登録されています', foreignKey: '予約履歴のある顧客は削除できません' },
  });

export type Menu = Entity & { name: string; durationMin: number; bufferMin: number; priceYen: number; taxRate: number; active: boolean };
export const menuRepo = (db: DatabaseSync) =>
  sqliteRepository<Menu>(db, {
    table: 'menus',
    columns: { name: 'name', durationMin: 'duration_min', bufferMin: 'buffer_min', priceYen: 'price_yen', taxRate: 'tax_rate', active: 'active' },
    decode: (k, v) => (k === 'active' ? v === 1 : v),
    encode: (k, v) => (k === 'active' ? (v ? 1 : 0) : (v as number | string)),
    messages: { foreignKey: '予約のあるメニューは削除できません（無効化してください）' },
  });

export type Shop = Entity & { name: string; openTime: string; closeTime: string; slotMinutes: number; capacity: number; closedWeekdays: number[]; openOnHolidays: boolean; minLeadMinutes: number };
export const shopRepo = (db: DatabaseSync) =>
  sqliteRepository<Shop>(db, {
    table: 'shops',
    columns: { name: 'name', openTime: 'open_time', closeTime: 'close_time', slotMinutes: 'slot_minutes', capacity: 'capacity', closedWeekdays: 'closed_weekdays', openOnHolidays: 'open_on_holidays', minLeadMinutes: 'min_lead_minutes' },
    decode: (k, v) => (k === 'closedWeekdays' ? JSON.parse(v as string) : k === 'openOnHolidays' ? v === 1 : v),
    encode: (k, v) => (k === 'closedWeekdays' ? JSON.stringify(v) : k === 'openOnHolidays' ? (v ? 1 : 0) : (v as number | string)),
    messages: { foreignKey: '予約のある店舗は削除できません' },
  });

type UserRow = { id: number; email: string; password_hash: string; role: Role | null };
// 複数ロールを持つ場合は最上位（owner > manager > staff）を採用する
const USER_SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY CASE r.name WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;
const toUser = (r: UserRow): User => ({ id: String(r.id), email: r.email, passwordHash: r.password_hash, role: r.role ?? 'staff' });

export function userStore(db: DatabaseSync): UserStore & { createWithRole(email: string, hash: string, role: Role): User | 'email_taken'; list(): { id: string; email: string; role: Role; status: string }[]; setStatus(id: string, status: 'active' | 'suspended'): boolean } {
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
    list: () =>
      (db.prepare("SELECT u.id, u.email, u.status, (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id LIMIT 1) AS role FROM users u WHERE u.deleted_at IS NULL ORDER BY u.id").all() as { id: number; email: string; status: string; role: Role }[]).map((r) => ({ ...r, id: String(r.id) })),
    setStatus: (id, status) => db.prepare('UPDATE users SET status = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ? AND deleted_at IS NULL').run(status, Number(id)).changes > 0,
  };
}
