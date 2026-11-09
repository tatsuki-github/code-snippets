-- vessel-tracking。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('analyst');
-- 船舶。mmsi = 9 桁の識別番号
CREATE TABLE vessels (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, mmsi TEXT NOT NULL UNIQUE CHECK (length(mmsi) = 9), created_at TEXT NOT NULL);
-- ゾーン(港・錨地など): 中心と半径(m)
CREATE TABLE zones (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90), lon REAL NOT NULL CHECK (lon BETWEEN -180 AND 180), radius_m REAL NOT NULL CHECK (radius_m > 0));
-- 位置(UTC のミリ秒)。同じ船・同じ時刻は 1 件(再送で増えない)
CREATE TABLE positions (vessel_id INTEGER NOT NULL REFERENCES vessels (id), t INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, PRIMARY KEY (vessel_id, t)) WITHOUT ROWID;
