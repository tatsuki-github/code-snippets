-- 交通情報(時刻表の検索)(transit-timetable)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE stops (id TEXT PRIMARY KEY, name TEXT NOT NULL);
-- 便。day_types は 'weekday,saturday,holiday' のようにカンマ区切り
CREATE TABLE trips (id TEXT PRIMARY KEY, route TEXT NOT NULL, day_types TEXT NOT NULL, imported_at TEXT NOT NULL);
-- 便ごとの停車(seq 順)。minutes = 運行日の始まりからの分(25:30 は 1530)
CREATE TABLE trip_stops (trip_id TEXT NOT NULL REFERENCES trips (id), seq INTEGER NOT NULL, stop_id TEXT NOT NULL REFERENCES stops (id), minutes INTEGER NOT NULL, PRIMARY KEY (trip_id, seq));
-- 臨時ダイヤ(年末年始や運休日などに、運行日のダイヤの種類を上書きする)
CREATE TABLE day_overrides (date TEXT PRIMARY KEY, day_type TEXT NOT NULL CHECK (day_type IN ('weekday', 'saturday', 'holiday')), note TEXT);
CREATE TRIGGER trips_audit_insert AFTER INSERT ON trips BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('trips', NEW.id, 'insert', NULL, json_object('route', NEW.route, 'day_types', NEW.day_types), (SELECT actor FROM app_context));
END;
