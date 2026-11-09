-- inspection-plan。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('inspector');
-- 点検対象(橋・トンネル・信号機など)。next_due = 次回の点検期限、planned_on = 計画した実施日、urgent = 直近の判定が S
CREATE TABLE assets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, interval_months INTEGER NOT NULL CHECK (interval_months BETWEEN 1 AND 120), next_due TEXT NOT NULL, last_done TEXT, last_grade TEXT CHECK (last_grade IN ('A', 'B', 'C', 'S')), planned_on TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')));
-- 点検の記録。判定と、それによって変わった期限を残す
CREATE TABLE inspections (id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL REFERENCES assets (id), done_on TEXT NOT NULL, grade TEXT NOT NULL CHECK (grade IN ('A', 'B', 'C', 'S')), notes TEXT, inspector_id INTEGER NOT NULL, due_before TEXT NOT NULL, due_after TEXT NOT NULL, kind TEXT NOT NULL, reason TEXT NOT NULL, UNIQUE (asset_id, done_on));
CREATE TRIGGER assets_audit_update AFTER UPDATE ON assets BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('assets', NEW.id, 'update', json_object('next_due', OLD.next_due, 'interval_months', OLD.interval_months, 'status', OLD.status), json_object('next_due', NEW.next_due, 'interval_months', NEW.interval_months, 'status', NEW.status), (SELECT actor FROM app_context));
END;
