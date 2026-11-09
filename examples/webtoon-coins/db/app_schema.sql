-- webtoon-coins。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('reader');
-- 作品。free_first = 最初の N 話は無料、free_after_days = 公開から N 日後に無料開放、ticket_* = 待てば無料のチケット(上限・回復の分)
CREATE TABLE works (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL UNIQUE, free_first INTEGER NOT NULL DEFAULT 0, free_after_days INTEGER, ticket_max INTEGER NOT NULL DEFAULT 2, ticket_interval_min INTEGER NOT NULL DEFAULT 1440);
CREATE TABLE episodes (id INTEGER PRIMARY KEY AUTOINCREMENT, work_id INTEGER NOT NULL REFERENCES works (id), no INTEGER NOT NULL CHECK (no >= 1), title TEXT NOT NULL, released_at INTEGER NOT NULL, price_coins INTEGER NOT NULL CHECK (price_coins >= 0), UNIQUE (work_id, no));
-- コインの増減(追記専用)。ref = 決済の番号など(同じ ref は一度だけ)
CREATE TABLE coin_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, delta INTEGER NOT NULL CHECK (delta != 0), reason TEXT NOT NULL, ref TEXT UNIQUE, at INTEGER NOT NULL);
CREATE TRIGGER coin_ledger_no_update BEFORE UPDATE ON coin_ledger BEGIN SELECT RAISE(ABORT, 'coin_ledger is append-only'); END;
CREATE TRIGGER coin_ledger_no_delete BEFORE DELETE ON coin_ledger BEGIN SELECT RAISE(ABORT, 'coin_ledger is append-only'); END;
-- 利用者 × 作品のチケット(回復の途中経過を持つ)
CREATE TABLE ticket_states (user_id INTEGER NOT NULL, work_id INTEGER NOT NULL REFERENCES works (id), tickets INTEGER NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (user_id, work_id));
-- 閲覧権。購入(永続)は 1 人 1 話に 1 件まで。チケット・レンタルは期限つき
CREATE TABLE unlocks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, episode_id INTEGER NOT NULL REFERENCES episodes (id), kind TEXT NOT NULL CHECK (kind IN ('purchase', 'ticket', 'rental')), until INTEGER, at INTEGER NOT NULL);
CREATE UNIQUE INDEX unlocks_one_purchase ON unlocks (user_id, episode_id) WHERE kind = 'purchase';
