-- 適性アセスメント(assessment)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- min_norm = 偏差値を「信頼できる」とする最小の受検者数、grace_sec = 制限時間後に回答を受け付ける猶予(通信の遅れ)
INSERT INTO settings (key, value) VALUES ('min_norm', '30'), ('grace_sec', '10');
CREATE TABLE assessments (id TEXT PRIMARY KEY, title TEXT NOT NULL, time_limit_min INTEGER NOT NULL CHECK (time_limit_min > 0), questions TEXT NOT NULL, created_at TEXT NOT NULL);
-- 受検。token_hash = 招待トークンの SHA-256(トークンそのものは保存しない)
CREATE TABLE attempts (
  id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL REFERENCES assessments (id), candidate_name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('invited', 'started', 'submitted')), started_at TEXT, deadline TEXT, submitted_at TEXT, late INTEGER NOT NULL DEFAULT 0,
  answers TEXT NOT NULL DEFAULT '{}', scores TEXT, created_at TEXT NOT NULL
);
CREATE TRIGGER attempts_audit_update AFTER UPDATE ON attempts BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('attempts', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
