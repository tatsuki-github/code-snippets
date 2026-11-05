import type { DatabaseSync } from 'node:sqlite';
import type { User, UserStore } from './lib/authApi';
import { transaction } from './lib/sqliteDb';
import { sqliteRepository } from './lib/sqliteRepository';
import type { Entity } from './lib/crudResource';
import { HttpError } from './lib/httpApp';

export type Role = 'manager' | 'trainee';
export type RubricItem = { id: string; label: string; description: string; weight: number };

const bad = (path: string, message: string) => new HttpError(422, '入力内容を確認してください', 'validation_error', [{ path, message }]);
/** 採点基準の検証（1〜8 項目、ID は英小文字と _、重みは 1〜10）。 */
export function normalizeRubric(r: unknown): RubricItem[] {
  if (!Array.isArray(r) || r.length < 1 || r.length > 8) throw bad('rubric', '採点基準は1〜8項目で指定してください');
  const seen = new Set<string>();
  return r.map((x, i) => {
    const o = x as Record<string, unknown>;
    if (typeof o?.id !== 'string' || !/^[a-z_]{2,20}$/.test(o.id) || seen.has(o.id)) throw bad(`rubric[${i}].id`, 'ID は英小文字と _ の2〜20文字で、重複しないようにしてください');
    seen.add(o.id);
    if (typeof o.label !== 'string' || !o.label.trim() || [...o.label].length > 30) throw bad(`rubric[${i}].label`, '項目名は30文字以内で入力してください');
    if (typeof o.description !== 'string' || !o.description.trim() || [...o.description].length > 200) throw bad(`rubric[${i}].description`, '説明は200文字以内で入力してください');
    if (!Number.isInteger(o.weight) || (o.weight as number) < 1 || (o.weight as number) > 10) throw bad(`rubric[${i}].weight`, '重みは1〜10の整数にしてください');
    return { id: o.id, label: o.label.trim(), description: o.description.trim(), weight: o.weight as number };
  });
}

export type Scenario = Entity & { title: string; difficulty: number; situation: string; openingLine: string; objective: string; rubric: RubricItem[]; maxTurns: number; active: boolean };
export const scenarioRepo = (db: DatabaseSync) =>
  sqliteRepository<Scenario>(db, {
    table: 'scenarios',
    columns: { title: 'title', difficulty: 'difficulty', situation: 'situation', openingLine: 'opening_line', objective: 'objective', rubric: 'rubric', maxTurns: 'max_turns', active: 'active' },
    decode: (k, v) => (k === 'rubric' ? JSON.parse(v as string) : k === 'active' ? v === 1 : v),
    encode: (k, v) => (k === 'rubric' ? JSON.stringify(v) : k === 'active' ? (v ? 1 : 0) : (v as string | number)),
    normalize: (d) => (d.rubric !== undefined ? { ...d, rubric: normalizeRubric(d.rubric) } : d),
    searchColumns: ['title'],
    messages: { foreignKey: '受講履歴のあるシナリオは削除できません（無効にしてください）' },
  });

export type Manual = Entity & { title: string; body: string };
export const manualRepo = (db: DatabaseSync, onChange: () => void) => {
  const base = sqliteRepository<Manual>(db, { table: 'manuals', columns: { title: 'title', body: 'body' }, searchColumns: ['title', 'body'] });
  // 変更のたびに検索索引を作り直す
  return {
    ...base,
    create: async (d: Parameters<typeof base.create>[0]) => { const r = await base.create(d); onChange(); return r; },
    update: async (...a: Parameters<typeof base.update>) => { const r = await base.update(...a); onChange(); return r; },
    delete: async (id: string) => { const r = await base.delete(id); onChange(); return r; },
  };
};

type UserRow = { id: number; email: string; password_hash: string; role: Role | null };
const USER_SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY CASE r.name WHEN 'manager' THEN 0 ELSE 1 END LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;
const toUser = (r: UserRow): User => ({ id: String(r.id), email: r.email, passwordHash: r.password_hash, role: r.role ?? 'trainee' });

export function userStore(db: DatabaseSync): UserStore & { createWithRole(email: string, hash: string, role: Role): User | 'email_taken'; list(): { id: string; email: string; role: Role }[] } {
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
    list: () => (db.prepare(`${USER_SQL} ORDER BY u.id`).all() as UserRow[]).map((r) => ({ id: String(r.id), email: r.email, role: r.role ?? 'trainee' })),
  };
}
