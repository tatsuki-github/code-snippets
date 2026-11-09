-- smart-building。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('member');
CREATE TABLE rooms (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, floor INTEGER NOT NULL, capacity INTEGER NOT NULL CHECK (capacity > 0), active INTEGER NOT NULL DEFAULT 1);
-- 定例(繰り返し)の予約。rule_json = 繰り返しの規則(開始・終了・曜日など)
CREATE TABLE series (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id INTEGER NOT NULL REFERENCES rooms (id), organizer_id INTEGER NOT NULL, title TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, rule_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')));
-- 予約。時刻は 'HH:MM'(15 分単位)。released = 開始から 10 分以内にチェックインされず解放された
CREATE TABLE reservations (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id INTEGER NOT NULL REFERENCES rooms (id), date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, title TEXT NOT NULL, organizer_id INTEGER NOT NULL, series_id INTEGER REFERENCES series (id), status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'checked_in', 'released', 'cancelled')), created_at TEXT NOT NULL, CHECK (end_time > start_time));
-- 定例の同じ日を二重に作らない(取り消した回を延長のバッチが作り直さない)
CREATE UNIQUE INDEX reservations_series_day ON reservations (series_id, date) WHERE series_id IS NOT NULL;
CREATE INDEX reservations_room_day ON reservations (room_id, date);
CREATE TRIGGER reservations_audit_update AFTER UPDATE ON reservations BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('reservations', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
