-- 製造業向けeラーニング(training-lms)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('manager'), ('learner');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 講座。設問を変えると version が上がる(受験記録には受験時点の設問を写して残す)
CREATE TABLE courses (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  pass_percent INTEGER NOT NULL CHECK (pass_percent BETWEEN 0 AND 100), pick INTEGER, time_limit_min INTEGER NOT NULL CHECK (time_limit_min > 0),
  max_attempts INTEGER NOT NULL CHECK (max_attempts > 0), cooldown_min INTEGER NOT NULL DEFAULT 0, valid_months INTEGER NOT NULL CHECK (valid_months > 0),
  renew_window_days INTEGER NOT NULL DEFAULT 60, questions_json TEXT NOT NULL, created_at TEXT NOT NULL
);
-- 受講の割り当て(必須研修)。期限は日本時間の日付
CREATE TABLE assignments (user_id INTEGER NOT NULL REFERENCES users (id), course_id TEXT NOT NULL REFERENCES courses (id), due_on TEXT NOT NULL, assigned_by INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, course_id));
CREATE TABLE attempts (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id), course_id TEXT NOT NULL REFERENCES courses (id), course_version INTEGER NOT NULL,
  questions_json TEXT NOT NULL, paper_json TEXT NOT NULL, started_at TEXT NOT NULL, deadline_at TEXT NOT NULL,
  submitted_at TEXT, answers_json TEXT, earned INTEGER, total INTEGER, passed INTEGER, late INTEGER NOT NULL DEFAULT 0
);
-- 受験中は 1 人 1 講座につき 1 件まで(二重に開始しても 2 件目は作られない)
CREATE UNIQUE INDEX ux_attempt_in_progress ON attempts (user_id, course_id) WHERE submitted_at IS NULL;
CREATE TABLE certificates (number TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id), course_id TEXT NOT NULL REFERENCES courses (id), attempt_id TEXT NOT NULL UNIQUE REFERENCES attempts (id), issued_on TEXT NOT NULL, expires_on TEXT NOT NULL);
CREATE TRIGGER courses_audit_update AFTER UPDATE ON courses BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('courses', NEW.id, 'update', json_object('version', OLD.version, 'pass_percent', OLD.pass_percent), json_object('version', NEW.version, 'pass_percent', NEW.pass_percent), (SELECT actor FROM app_context));
END;
