-- PostgreSQL: 論理削除（deleted_at）と、削除済みを除外するビュー・部分ユニーク制約。

ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- 削除していない行だけでメールアドレスの一意性を保証する（削除後に同じメールで再登録できる）
CREATE UNIQUE INDEX IF NOT EXISTS users_email_active_key ON users (lower(email)) WHERE deleted_at IS NULL;

-- アプリケーションからは通常このビューを参照する
CREATE OR REPLACE VIEW active_users AS
  SELECT * FROM users WHERE deleted_at IS NULL;

-- 削除と復元
UPDATE users SET deleted_at = now() WHERE id = :id AND deleted_at IS NULL;
UPDATE users SET deleted_at = NULL WHERE id = :id;
