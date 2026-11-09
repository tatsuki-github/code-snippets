-- 監査ログ: 業務テーブルの変更前後を JSON で自動記録し、記録自体の改ざん（更新・削除）をトリガーで禁止する（SQLite 3.38+）
CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY,
  table_name TEXT NOT NULL,
  row_id     TEXT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  old_values TEXT CHECK (old_values IS NULL OR json_valid(old_values)),
  new_values TEXT CHECK (new_values IS NULL OR json_valid(new_values)),
  actor      TEXT,  -- 操作した人（app_context から取得）
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_audit_table_row ON audit_log (table_name, row_id, id);

-- SQLite にはセッション変数が無いため、1 行だけのテーブルで「現在の操作者」を渡す（接続ごとに設定する）
CREATE TABLE app_context (id INTEGER PRIMARY KEY CHECK (id = 1), actor TEXT);
INSERT INTO app_context (id, actor) VALUES (1, NULL);

CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;


-- PostgreSQL への移植: トリガー関数 1 つ（to_jsonb(OLD)/to_jsonb(NEW)）を全テーブルで共用でき、操作者は set_config('app.actor', ..., true) で渡す。
