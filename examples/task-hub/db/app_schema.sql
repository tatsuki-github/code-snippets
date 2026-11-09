-- task-hub。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('member');
-- ツールごとの状態・優先度の対応表(JSON。キーは小文字)
CREATE TABLE task_sources (source TEXT PRIMARY KEY, status_map_json TEXT NOT NULL, priority_map_json TEXT NOT NULL);
-- 一元化したタスク。key = ツール:外部 ID。archived = 全件同期でツール側から消えた。merged_into = 重複としてまとめた先
CREATE TABLE tasks (key TEXT PRIMARY KEY, source TEXT NOT NULL REFERENCES task_sources (source), external_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, priority INTEGER NOT NULL, due TEXT, assignee TEXT, created_at INTEGER, updated_at INTEGER, blocked_by_json TEXT NOT NULL DEFAULT '[]', url TEXT, warnings_json TEXT NOT NULL DEFAULT '[]', archived INTEGER NOT NULL DEFAULT 0, merged_into TEXT REFERENCES tasks (key), synced_at INTEGER NOT NULL, UNIQUE (source, external_id));
CREATE INDEX tasks_assignee ON tasks (assignee);
CREATE TRIGGER tasks_audit_update AFTER UPDATE OF merged_into, archived ON tasks BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('tasks', NEW.key, 'update', json_object('merged_into', OLD.merged_into, 'archived', OLD.archived), json_object('merged_into', NEW.merged_into, 'archived', NEW.archived), (SELECT actor FROM app_context));
END;
