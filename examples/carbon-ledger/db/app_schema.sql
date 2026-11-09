-- carbon-ledger。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('staff');
CREATE TABLE sites (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
-- 排出係数(年度・出典つき)。period の月(YYYY-MM)に有効なのは、valid_from が最も新しいもの。
-- kind = standard: unit あたり kg_per_unit(kg-CO2e)。kind = fuel: 単位発熱量 heat_gj_per_unit と炭素排出係数 carbon_t_per_gj(温対法の算定式)
CREATE TABLE factors (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('standard', 'fuel')), unit TEXT NOT NULL, kg_per_unit REAL, heat_gj_per_unit REAL, carbon_t_per_gj REAL, valid_from TEXT NOT NULL, source TEXT NOT NULL, UNIQUE (code, valid_from));
-- 活動量。排出量は登録時点の係数で計算して控える(あとで係数を改定しても、締めた年度の数字は変わらない)
CREATE TABLE activities (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites (id), period TEXT NOT NULL, scope INTEGER NOT NULL CHECK (scope IN (1, 2, 3)), category TEXT, code TEXT NOT NULL, amount REAL NOT NULL CHECK (amount >= 0), unit TEXT NOT NULL, certificate_kwh REAL, kg REAL NOT NULL, market_kg REAL, factor_id INTEGER NOT NULL REFERENCES factors (id), market_factor_id INTEGER REFERENCES factors (id), evidence TEXT, created_by INTEGER NOT NULL, UNIQUE (site_id, period, code));
CREATE TABLE year_locks (year INTEGER PRIMARY KEY, locked_at TEXT NOT NULL);
CREATE TABLE year_metrics (year INTEGER PRIMARY KEY, revenue_yen INTEGER, floor_area_m2 REAL);
-- 削減目標(1 行)
CREATE TABLE targets (id INTEGER PRIMARY KEY CHECK (id = 1), base_year INTEGER NOT NULL, base_kg REAL NOT NULL, target_year INTEGER NOT NULL, reduction_pct REAL NOT NULL);
CREATE TRIGGER year_locks_no_delete BEFORE DELETE ON year_locks BEGIN SELECT RAISE(ABORT, 'year_locks cannot be deleted'); END;
