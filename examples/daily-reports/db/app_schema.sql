-- 全国の拠点の日報ダッシュボード(daily-reports)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE branches (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, region TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
-- 日報。同じ拠点・同じ日は上書き(再提出)。submitted_on = 最初に提出した日(提出遅れの判定に使う)
CREATE TABLE reports (branch_id INTEGER NOT NULL REFERENCES branches (id), date TEXT NOT NULL, sales INTEGER NOT NULL CHECK (sales >= 0), visits INTEGER NOT NULL CHECK (visits >= 0), note TEXT, submitted_on TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (branch_id, date));
CREATE TRIGGER reports_audit_update AFTER UPDATE ON reports BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('reports', NEW.branch_id || ':' || NEW.date, 'update', json_object('sales', OLD.sales, 'visits', OLD.visits), json_object('sales', NEW.sales, 'visits', NEW.visits), (SELECT actor FROM app_context));
END;
