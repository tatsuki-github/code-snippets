-- ev-charging。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 拠点の設定(1 行): 充電に使える上限(kW)と時間帯別の料金表(JSON)
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), site_kw REAL NOT NULL, tariff_json TEXT NOT NULL);
INSERT INTO settings (id, site_kw, tariff_json) VALUES (1, 20, '{"base":31,"bands":[{"from":"23:00","to":"07:00","yen":18.5},{"from":"17:00","to":"23:00","yen":37.5}]}');
CREATE TABLE chargers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, max_kw REAL NOT NULL CHECK (max_kw > 0), active INTEGER NOT NULL DEFAULT 1);
-- 充電の予約。時刻は UTC のミリ秒で保存(表示は日本時間)。need_kwh = 電池に入れたい量
CREATE TABLE charge_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, charger_id INTEGER NOT NULL REFERENCES chargers (id), vehicle TEXT NOT NULL, need_kwh REAL NOT NULL CHECK (need_kwh > 0), efficiency REAL NOT NULL, plug_at INTEGER NOT NULL, ready_by INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'planned', 'completed', 'cancelled')), shortfall_kwh REAL NOT NULL DEFAULT 0, immediate_cost REAL, billed_yen INTEGER, created_by INTEGER NOT NULL, CHECK (ready_by > plug_at));
CREATE TABLE plan_slots (session_id INTEGER NOT NULL REFERENCES charge_sessions (id), start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL, kwh REAL NOT NULL, yen REAL NOT NULL, PRIMARY KEY (session_id, start_ms));
CREATE TRIGGER charge_sessions_audit_update AFTER UPDATE ON charge_sessions BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('charge_sessions', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
