import { createApp } from './httpApp';
import { createAuth } from './authApi';
import { hashPassword } from './passwordHash';
import { openSqlite } from './sqliteDb';
import { sqliteUserStore } from './sqliteUserStore';
import { readFileSync } from 'node:fs';

const db = openSqlite(':memory:');
db.exec(readFileSync('db/rbac_schema.sql', 'utf8')); // rbac_schema.sql（ユーザー・ロール）を先に適用
db.exec("INSERT INTO roles (name) VALUES ('admin'), ('member')");

// 例 1: 基本。自己登録を許す認証 API にそのまま渡せる
const users = sqliteUserStore(db, { defaultRole: 'member', rolePriority: ['admin', 'member'] });
const app = createApp();
createAuth({ users, jwtSecret: process.env.JWT_SECRET!, issuer: 'my-app' }).register(app, '/api/auth');

// 例 2: 管理者の初期作成。ロール名が roles に無ければ例外（黙って無権限のユーザーを作らない）
users.createWithRole('admin@example.com', await hashPassword('long-enough-password'), 'admin');

// 例 3: 作成と同じトランザクションでテナントに所属させる
db.exec('CREATE TABLE memberships (user_id INTEGER PRIMARY KEY REFERENCES users (id), tenant_id TEXT NOT NULL)');
const tenantUsers = sqliteUserStore<string>(db, { defaultRole: 'member', onCreate: (d, userId, tenantId) => void d.prepare('INSERT INTO memberships VALUES (?, ?)').run(userId, tenantId) });
tenantUsers.createWithRole('taro@example.com', await hashPassword('long-enough-password'), 'member', 'tenant-acme');

// 注意: createWithRole は重複メールで例外を投げず 'email_taken' を返す。他の行と同じトランザクションで作るときは、自分で投げて全体を取り消す
//   transaction(db, () => { db.prepare('INSERT INTO orgs ...').run(...); const r = users.createWithRole(...); if (r === 'email_taken') throw new Error('email_taken'); });
