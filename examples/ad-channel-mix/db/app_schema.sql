-- ad-channel-mix。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('marketer');
-- 採用媒体。min_budget / max_budget = 週あたりの下限・上限(円)
CREATE TABLE channels (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, min_budget INTEGER NOT NULL DEFAULT 0 CHECK (min_budget >= 0), max_budget INTEGER CHECK (max_budget IS NULL OR max_budget >= min_budget), active INTEGER NOT NULL DEFAULT 1);
-- 週ごとの実績。week_start = その週の月曜日(YYYY-MM-DD)。同じ週は上書き
CREATE TABLE weekly_stats (channel_id INTEGER NOT NULL REFERENCES channels (id), week_start TEXT NOT NULL, spend INTEGER NOT NULL CHECK (spend >= 0), applications INTEGER NOT NULL CHECK (applications >= 0), hires INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (channel_id, week_start), CHECK (hires <= applications));
-- 配分の提案(履歴)
CREATE TABLE plans (id INTEGER PRIMARY KEY AUTOINCREMENT, weekly_budget INTEGER NOT NULL, created_at TEXT NOT NULL, created_by INTEGER NOT NULL, result_json TEXT NOT NULL);
CREATE TRIGGER weekly_stats_audit_update AFTER UPDATE ON weekly_stats BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('weekly_stats', NEW.channel_id || ':' || NEW.week_start, 'update', json_object('spend', OLD.spend, 'applications', OLD.applications), json_object('spend', NEW.spend, 'applications', NEW.applications), (SELECT actor FROM app_context));
END;
