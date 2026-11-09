-- LLM の出力評価と回帰テスト(llm-qa-lab)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- min_lower = 合格率の信頼区間の下限がこれ以上でないと合格にしない(ゲート)。alpha = 前回との比較の有意水準
CREATE TABLE suites (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, min_lower REAL NOT NULL DEFAULT 0, alpha REAL NOT NULL DEFAULT 0.05, created_at TEXT NOT NULL);
CREATE TABLE cases (suite_id TEXT NOT NULL REFERENCES suites (id), id TEXT NOT NULL, prompt TEXT NOT NULL, checks TEXT NOT NULL, PRIMARY KEY (suite_id, id));
CREATE TABLE runs (id TEXT PRIMARY KEY, suite_id TEXT NOT NULL REFERENCES suites (id), label TEXT NOT NULL, is_baseline INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
-- 1 問 × 1 回の出力の合否。missing = 出力が無かった問題(合格にしない)
CREATE TABLE samples (run_id TEXT NOT NULL REFERENCES runs (id), case_id TEXT NOT NULL, sample_no INTEGER NOT NULL, passed INTEGER NOT NULL, failed_checks TEXT NOT NULL, output TEXT, PRIMARY KEY (run_id, case_id, sample_no));
CREATE UNIQUE INDEX one_baseline_per_suite ON runs (suite_id) WHERE is_baseline = 1;
CREATE TRIGGER runs_audit_update AFTER UPDATE ON runs BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('runs', NEW.id, 'update', json_object('is_baseline', OLD.is_baseline), json_object('is_baseline', NEW.is_baseline), (SELECT actor FROM app_context));
END;
