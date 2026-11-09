-- 乗員の勤務割(crew-roster)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 勤務割の規則(法令・労使協定・社内基準の数値)。1 行だけ持ち、管理者が更新する
CREATE TABLE roster_rules (id INTEGER PRIMARY KEY CHECK (id = 1), rules TEXT NOT NULL);
INSERT INTO roster_rules (id, rules) VALUES (1, '{"minRestMin":660,"maxDutyMin":840,"maxConsecutiveDays":6,"windows":[{"days":28,"maxMin":6000}],"nightLimit":{"days":7,"maxCount":3},"daysOff":{"days":7,"off":1}}');
CREATE TABLE crew (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('captain', 'first_officer', 'cabin')), active INTEGER NOT NULL DEFAULT 1);
-- minutes = 数える勤務時間(乗務時間)、start_at/end_at は UTC の ISO 8601
CREATE TABLE duties (
  id TEXT PRIMARY KEY, crew_id INTEGER NOT NULL REFERENCES crew (id), start_at TEXT NOT NULL, end_at TEXT NOT NULL, minutes INTEGER NOT NULL CHECK (minutes >= 0), label TEXT,
  override_reason TEXT, created_by INTEGER NOT NULL, created_at TEXT NOT NULL, CHECK (end_at > start_at)
);
CREATE INDEX duties_crew ON duties (crew_id, start_at);
CREATE TRIGGER duties_audit_insert AFTER INSERT ON duties BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('duties', NEW.id, 'insert', NULL, json_object('crew_id', NEW.crew_id, 'start_at', NEW.start_at, 'end_at', NEW.end_at, 'override', NEW.override_reason), (SELECT actor FROM app_context));
END;
CREATE TRIGGER duties_audit_delete AFTER DELETE ON duties BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('duties', OLD.id, 'delete', json_object('crew_id', OLD.crew_id, 'start_at', OLD.start_at, 'end_at', OLD.end_at), NULL, (SELECT actor FROM app_context));
END;
