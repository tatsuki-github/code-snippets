-- site-schedule。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('manager'), ('supervisor');
-- 現場。work_saturdays = 土曜も稼働するか。deadline = 竣工(完了)期限
CREATE TABLE sites (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, start_date TEXT NOT NULL, work_saturdays INTEGER NOT NULL DEFAULT 0, deadline TEXT);
-- 工程(作業)。days = 稼働日数(0 でマイルストーン)。trade = 職種(班)
CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites (id), name TEXT NOT NULL, trade TEXT NOT NULL, days INTEGER NOT NULL CHECK (days >= 0), not_before TEXT, UNIQUE (site_id, name));
CREATE TABLE task_deps (task_id INTEGER NOT NULL REFERENCES tasks (id), needs_task_id INTEGER NOT NULL REFERENCES tasks (id), lag INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (task_id, needs_task_id));
-- 休工日(雨天・安全点検など)。工程表は休工日を除いて計算し直す
CREATE TABLE closures (site_id INTEGER NOT NULL REFERENCES sites (id), date TEXT NOT NULL, reason TEXT NOT NULL, PRIMARY KEY (site_id, date));
-- 基準の工程表(ベースライン)。現在の計画との差(遅れ)を見るための保存
CREATE TABLE baselines (site_id INTEGER NOT NULL REFERENCES sites (id), task_id INTEGER NOT NULL REFERENCES tasks (id), start TEXT NOT NULL, end TEXT NOT NULL, PRIMARY KEY (site_id, task_id));
CREATE TRIGGER tasks_audit_update AFTER UPDATE ON tasks BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('tasks', NEW.id, 'update', json_object('days', OLD.days, 'not_before', OLD.not_before), json_object('days', NEW.days, 'not_before', NEW.not_before), (SELECT actor FROM app_context));
END;
