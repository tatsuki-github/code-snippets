-- matching-reco。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('member');
-- 会員のプロフィール。attrs_json = 公開してよい属性(年齢・地域・趣味など)、prefs_json = 希望条件、last_active_at = 最後の活動(UTC のミリ秒)
CREATE TABLE profiles (user_id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, attrs_json TEXT NOT NULL, prefs_json TEXT NOT NULL, visible INTEGER NOT NULL DEFAULT 1, last_active_at INTEGER NOT NULL);
CREATE TABLE likes (from_user INTEGER NOT NULL, to_user INTEGER NOT NULL, at_ms INTEGER NOT NULL, PRIMARY KEY (from_user, to_user), CHECK (from_user != to_user));
-- パス(今回は見送る)。until_ms まで候補に出さない
CREATE TABLE passes (from_user INTEGER NOT NULL, to_user INTEGER NOT NULL, until_ms INTEGER NOT NULL, PRIMARY KEY (from_user, to_user));
CREATE TABLE blocks (blocker INTEGER NOT NULL, blocked INTEGER NOT NULL, at_ms INTEGER NOT NULL, PRIMARY KEY (blocker, blocked), CHECK (blocker != blocked));
-- 成立したマッチ(user_a < user_b)
CREATE TABLE matches (user_a INTEGER NOT NULL, user_b INTEGER NOT NULL, at_ms INTEGER NOT NULL, PRIMARY KEY (user_a, user_b), CHECK (user_a < user_b));
