-- factory-oee。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 設備。shift_start / shift_end = 稼働計画('HH:MM' 日本時間)、breaks = 計画停止(昼休みなど。JSON)
CREATE TABLE machines (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, line TEXT NOT NULL, ideal_cycle_sec REAL NOT NULL CHECK (ideal_cycle_sec > 0), shift_start TEXT NOT NULL, shift_end TEXT NOT NULL, breaks_json TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1);
-- 停止の記録(UTC のミリ秒)。同じ設備で時間が重なる停止は登録できない
CREATE TABLE downtimes (id INTEGER PRIMARY KEY AUTOINCREMENT, machine_id INTEGER NOT NULL REFERENCES machines (id), start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL, reason TEXT NOT NULL, recorded_by INTEGER NOT NULL, CHECK (end_ms > start_ms));
-- 1 日の生産実績(同じ日は上書き)
CREATE TABLE production (machine_id INTEGER NOT NULL REFERENCES machines (id), date TEXT NOT NULL, total INTEGER NOT NULL CHECK (total >= 0), good INTEGER NOT NULL CHECK (good >= 0), PRIMARY KEY (machine_id, date), CHECK (good <= total));
CREATE TRIGGER production_audit_update AFTER UPDATE ON production BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('production', NEW.machine_id || ':' || NEW.date, 'update', json_object('total', OLD.total, 'good', OLD.good), json_object('total', NEW.total, 'good', NEW.good), (SELECT actor FROM app_context));
END;
