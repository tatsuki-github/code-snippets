-- 脆弱性管理(vuln-tracker)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- criticality: 1 = 低、2 = 中、3 = 高(高い資産は対応期限を半分にする)
CREATE TABLE assets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, criticality INTEGER NOT NULL DEFAULT 2 CHECK (criticality BETWEEN 1 AND 3));
CREATE TABLE findings (
  id TEXT PRIMARY KEY, asset_id INTEGER NOT NULL REFERENCES assets (id), cve TEXT NOT NULL, title TEXT NOT NULL, vector TEXT NOT NULL, score REAL NOT NULL, severity TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'fixed', 'accepted', 'false_positive')),
  first_found_on TEXT NOT NULL, last_seen_on TEXT NOT NULL, due_on TEXT NOT NULL, fixed_on TEXT, accepted_until TEXT, note TEXT,
  UNIQUE (asset_id, cve)
);
CREATE TABLE finding_events (id INTEGER PRIMARY KEY AUTOINCREMENT, finding_id TEXT NOT NULL REFERENCES findings (id), event TEXT NOT NULL, on_date TEXT NOT NULL, actor TEXT);
CREATE TRIGGER findings_audit_update AFTER UPDATE ON findings BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('findings', NEW.id, 'update',
    json_object('status', OLD.status, 'due_on', OLD.due_on, 'accepted_until', OLD.accepted_until), json_object('status', NEW.status, 'due_on', NEW.due_on, 'accepted_until', NEW.accepted_until), (SELECT actor FROM app_context));
END;
