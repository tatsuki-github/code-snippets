-- ユーザー・ロール・権限・セッションのスキーマ（SQLite 3.35+ で動作確認。PostgreSQL への移植メモは末尾）
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL CHECK (email = lower(email) AND instr(email, '@') > 1 AND length(email) <= 254),
  password_hash TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at    TEXT
);
-- 論理削除済みユーザーのメールは再登録できるよう、有効なユーザーの間だけ一意にする（部分ユニークインデックス）
CREATE UNIQUE INDEX ux_users_email_active ON users (email) WHERE deleted_at IS NULL;

CREATE TABLE roles (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (name GLOB '[a-z]*' AND name NOT GLOB '*[^a-z_]*')
);
CREATE TABLE permissions (
  id   INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code GLOB '[a-z]*:*')  -- 例: post:read, post:*
);
CREATE TABLE role_permissions (
  role_id       INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE user_roles (
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,  -- 使用中のロールは削除できない
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX idx_user_roles_role ON user_roles (role_id);

CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,  -- 推測不能なランダム値のハッシュを保存する
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_sessions_user ON sessions (user_id);

-- ユーザーごとの実効権限（有効なユーザーのみ）
CREATE VIEW user_permissions AS
SELECT DISTINCT ur.user_id, p.code
FROM user_roles ur
JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL AND u.status = 'active'
JOIN role_permissions rp ON rp.role_id = ur.role_id
JOIN permissions p ON p.id = rp.permission_id;

-- >>> EXAMPLE-BEGIN 以下は例です。案件では EXAMPLE-BEGIN から EXAMPLE-END までを削除し、自分のロール・テーブルに置き換えてください。
INSERT INTO roles (name) VALUES ('admin'), ('member');
INSERT INTO permissions (code) VALUES ('post:read'), ('post:write'), ('user:*');
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE (r.name = 'member' AND p.code IN ('post:read', 'post:write')) OR (r.name = 'admin');

-- <<< EXAMPLE-END

-- PostgreSQL への移植: INTEGER PRIMARY KEY → BIGINT GENERATED ALWAYS AS IDENTITY、TEXT 日時 → TIMESTAMPTZ DEFAULT now()、
-- GLOB → ~ （正規表現）、strftime → now()、email は citext 型にすると大文字小文字を区別しない一意制約にできる。
