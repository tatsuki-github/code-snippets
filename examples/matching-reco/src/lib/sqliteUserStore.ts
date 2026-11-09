import type { DatabaseSync } from 'node:sqlite';
import type { User, UserStore } from './authApi';
import { transaction } from './sqliteDb';

/**
 * authApi の UserStore を、rbac_schema.sql（users / roles / user_roles）に対して node:sqlite で実装する。
 * 論理削除済み・停止中のユーザーは見つからない扱い。ユーザー作成とロール付与は 1 つのトランザクション。
 * onCreate で「テナントへの所属」など案件固有の追加処理を同じトランザクションに入れられる（失敗すれば全体を取り消す）。
 */
type Row = { id: number; email: string; password_hash: string; role: string | null };
const SQL = `SELECT u.id, u.email, u.password_hash,
  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY ur.role_id LIMIT 1) AS role
  FROM users u WHERE u.deleted_at IS NULL AND u.status = 'active'`;

export type SqliteUserStoreOptions<Extra> = {
  /** ロールを持たないユーザーに与える扱い（DB には書かない）。 */
  defaultRole: string;
  /** 複数ロールを持つとき優先する順（先頭ほど強い）。未指定なら role_id の小さい順。 */
  rolePriority?: readonly string[];
  /** ユーザー作成と同じトランザクションで実行する。createWithRole の extra がそのまま渡る。 */
  onCreate?: (db: DatabaseSync, userId: number, extra: Extra) => void;
};

export function sqliteUserStore<Extra = undefined>(db: DatabaseSync, o: SqliteUserStoreOptions<Extra>): UserStore & { createWithRole(email: string, passwordHash: string, role: string, extra?: Extra): User | 'email_taken' } {
  const rank = (r: string | null) => (r && o.rolePriority ? (o.rolePriority.indexOf(r) < 0 ? 999 : o.rolePriority.indexOf(r)) : 0);
  const toUser = (db2: DatabaseSync, id: number): User | null => {
    // 優先順を指定した場合は全ロールを取り出して最も強いものを選ぶ
    const base = db2.prepare(`${SQL} AND u.id = ?`).get(id) as Row | undefined;
    if (!base) return null;
    let role = base.role;
    if (o.rolePriority) {
      const all = db2.prepare('SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?').all(id) as { name: string }[];
      role = all.map((x) => x.name).sort((a, b) => rank(a) - rank(b))[0] ?? null;
    }
    return { id: String(base.id), email: base.email, passwordHash: base.password_hash, role: role ?? o.defaultRole };
  };
  const createWithRole = (email: string, passwordHash: string, role: string, extra?: Extra): User | 'email_taken' => {
    try {
      return transaction(db, () => {
        const id = Number(db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, passwordHash).lastInsertRowid);
        const granted = db.prepare('INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?').run(id, role);
        if (granted.changes === 0) throw new RangeError(`unknown role: ${role}`); // roles に無いロール名は黙って無権限にしない
        o.onCreate?.(db, id, extra as Extra);
        return toUser(db, id)!;
      });
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) return 'email_taken';
      throw e;
    }
  };
  return {
    async findByEmail(email) {
      const r = db.prepare(`${SQL} AND u.email = ?`).get(email) as Row | undefined;
      return r ? toUser(db, r.id) : null;
    },
    async findById(id) {
      const n = Number(id);
      return Number.isInteger(n) ? toUser(db, n) : null;
    },
    async create(u) {
      return createWithRole(u.email, u.passwordHash, u.role);
    },
    createWithRole,
  };
}
