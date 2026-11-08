import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { sqliteUserStore } from '../scripts/catalog/scaffold-library/sqliteUserStore';
import { createApp } from '../scripts/catalog/scaffold-library/httpApp';
import { createAuth } from '../scripts/catalog/scaffold-library/authApi';
import { createTestClient } from '../scripts/catalog/scaffold-library/apiTestKit';
import { hashPassword } from '../scripts/catalog/scaffold-library/passwordHash';

const mkdb = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  // SQL スニペットの「例」ブロック(EXAMPLE-BEGIN〜END)は案件では取り除いて使う
  db.exec(readFileSync(join(__dirname, '../scripts/catalog/scaffold-library/rbac_schema.sql'), 'utf8').replace(/^-- >>> EXAMPLE-BEGIN.*\n[\s\S]*?^-- <<< EXAMPLE-END\n/gm, ''));
  db.exec("INSERT INTO roles (name) VALUES ('admin'), ('member')");
  return db;
};

describe('sqliteUserStore', () => {
  it('作成 → 検索(メール/ID)。メールの重複は email_taken、不正な ID は null', async () => {
    const store = sqliteUserStore(mkdb(), { defaultRole: 'member' });
    const u = await store.create({ email: 'a@example.com', passwordHash: 'h', role: 'admin' });
    expect(u).toMatchObject({ email: 'a@example.com', role: 'admin', passwordHash: 'h' });
    expect(await store.create({ email: 'a@example.com', passwordHash: 'h2', role: 'member' })).toBe('email_taken');
    expect((await store.findByEmail('a@example.com'))?.id).toBe((u as { id: string }).id);
    expect((await store.findById((u as { id: string }).id))?.email).toBe('a@example.com');
    expect(await store.findById('abc')).toBeNull();
    expect(await store.findById("1 OR 1=1")).toBeNull();
    expect(await store.findByEmail('nobody@example.com')).toBeNull();
  });
  it('未知のロール名は例外になり、ユーザーも残らない(黙って無権限にしない)', async () => {
    const db = mkdb();
    const store = sqliteUserStore(db, { defaultRole: 'member' });
    expect(() => store.createWithRole('a@example.com', 'h', 'superuser')).toThrow(/unknown role/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 });
  });
  it('複数ロールは rolePriority の強い方、無ければ defaultRole', async () => {
    const db = mkdb();
    const store = sqliteUserStore(db, { defaultRole: 'guest', rolePriority: ['admin', 'member'] });
    const u = store.createWithRole('a@example.com', 'h', 'member') as { id: string };
    db.prepare('INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?').run(Number(u.id), 'admin');
    expect((await store.findById(u.id))?.role).toBe('admin');
    db.prepare('DELETE FROM user_roles').run();
    expect((await store.findById(u.id))?.role).toBe('guest');
  });
  it('停止中・論理削除されたユーザーは見つからない', async () => {
    const db = mkdb();
    const store = sqliteUserStore(db, { defaultRole: 'member' });
    const a = store.createWithRole('a@example.com', 'h', 'member') as { id: string };
    const b = store.createWithRole('b@example.com', 'h', 'member') as { id: string };
    db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(Number(a.id));
    db.prepare("UPDATE users SET deleted_at = '2026-01-01' WHERE id = ?").run(Number(b.id));
    expect(await store.findByEmail('a@example.com')).toBeNull();
    expect(await store.findById(b.id)).toBeNull();
    expect(store.createWithRole('b@example.com', 'h', 'member')).toMatchObject({ email: 'b@example.com' }); // 削除済みのメールは再登録できる
  });
  it('onCreate が失敗したらユーザーもロールも作られない(同一トランザクション)', () => {
    const db = mkdb();
    db.exec('CREATE TABLE memberships (user_id INTEGER PRIMARY KEY REFERENCES users (id), tenant_id TEXT NOT NULL)');
    const store = sqliteUserStore<string | undefined>(db, { defaultRole: 'member', onCreate: (d, id, tenant) => void d.prepare('INSERT INTO memberships VALUES (?, ?)').run(id, tenant as string) });
    expect(() => store.createWithRole('a@example.com', 'h', 'member', undefined)).toThrow();
    expect(db.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM user_roles').get()).toEqual({ n: 0 });
    store.createWithRole('b@example.com', 'h', 'member', 'T1');
    expect(db.prepare('SELECT tenant_id FROM memberships').get()).toEqual({ tenant_id: 'T1' });
  });
  it('authApi と組み合わせてログインできる(自己登録 → ログイン → /me)', async () => {
    const store = sqliteUserStore(mkdb(), { defaultRole: 'member' });
    const app = createApp();
    const auth = createAuth({ users: store, jwtSecret: 'x'.repeat(40) });
    auth.register(app, '/auth');
    app.use(auth.authenticate(true)); // 任意認証(登録・ログインは未認証で通す)
    const c = createTestClient(app);
    expect((await c.post('/auth/register', { email: 'a@example.com', password: 'long-enough-password' })).status).toBe(201);
    const login = await c.post('/auth/login', { email: 'a@example.com', password: 'long-enough-password' });
    expect(login.status).toBe(200);
    c.setToken(login.body.accessToken);
    expect((await c.get('/auth/me')).body.user).toMatchObject({ email: 'a@example.com', role: 'member' });
    expect(await hashPassword('x')).toBeTruthy();
  });
});
