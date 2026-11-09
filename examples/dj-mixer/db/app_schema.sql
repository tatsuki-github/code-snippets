-- dj-mixer。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('dj');
-- 曲。camelot = 正規化したキー(8A など)、energy = 1〜10
CREATE TABLE tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, artist TEXT NOT NULL, bpm REAL NOT NULL CHECK (bpm BETWEEN 40 AND 250), camelot TEXT NOT NULL, energy INTEGER CHECK (energy BETWEEN 1 AND 10), duration_sec INTEGER CHECK (duration_sec > 0), created_by INTEGER NOT NULL, UNIQUE (artist, title));
-- セット(曲の並び)
CREATE TABLE sets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, owner_id INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE set_tracks (set_id INTEGER NOT NULL REFERENCES sets (id), position INTEGER NOT NULL, track_id INTEGER NOT NULL REFERENCES tracks (id), PRIMARY KEY (set_id, position));
