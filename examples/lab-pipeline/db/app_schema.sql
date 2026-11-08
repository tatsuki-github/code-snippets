-- 遺伝子解析ラボの業務フロー(lab-pipeline)。rbac_schema.sql、audit_log.sql、(documentNumber の)sequences を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('tech'), ('reviewer'), ('worker');   -- worker=解析ワーカー(サービスアカウント)
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);

-- パイプラインの定義は版ごとに不変(過去の解析を再現できるように、更新・削除をトリガーで禁止)
CREATE TABLE pipelines (id TEXT PRIMARY KEY, name TEXT NOT NULL, version INTEGER NOT NULL, steps TEXT NOT NULL CHECK (json_valid(steps)), params TEXT NOT NULL CHECK (json_valid(params)), created_by INTEGER NOT NULL, created_at TEXT NOT NULL, UNIQUE (name, version));
CREATE TRIGGER pipelines_immutable_u BEFORE UPDATE ON pipelines BEGIN SELECT RAISE(ABORT, 'pipelines are immutable'); END;
CREATE TRIGGER pipelines_immutable_d BEFORE DELETE ON pipelines BEGIN SELECT RAISE(ABORT, 'pipelines are immutable'); END;

CREATE TABLE plates (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, format INTEGER NOT NULL CHECK (format IN (96, 384)), created_by INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE samples (
  id TEXT PRIMARY KEY,                        -- 検体 ID(S + 8 桁の連番 + 検査文字)
  seq INTEGER NOT NULL UNIQUE,
  subject_enc TEXT NOT NULL,                  -- 被検者の識別子(暗号化)。平文では持たない
  subject_idx TEXT NOT NULL,                  -- 完全一致検索用のブラインドインデックス
  kind TEXT NOT NULL CHECK (kind IN ('blood', 'saliva', 'tissue')),
  status TEXT NOT NULL CHECK (status IN ('received', 'plated', 'in_analysis', 'qc_failed', 'analyzed', 'reported', 'disposed')),
  plate_id TEXT REFERENCES plates (id), well TEXT,
  received_by INTEGER NOT NULL, received_at TEXT NOT NULL, reported_at TEXT, disposed_reason TEXT,
  CHECK ((plate_id IS NULL) = (well IS NULL))
);
CREATE UNIQUE INDEX ux_samples_well ON samples (plate_id, well) WHERE plate_id IS NOT NULL;   -- 1 つのウェルに 2 つの検体を置けない
CREATE INDEX ix_samples_subject ON samples (subject_idx);

CREATE TABLE runs (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, pipeline_id TEXT NOT NULL REFERENCES pipelines (id), reference_genome TEXT NOT NULL,
  manifest TEXT NOT NULL CHECK (json_valid(manifest)), manifest_hash TEXT NOT NULL,   -- 入力・パイプラインの版・参照ゲノムの指紋(再現性の確認用)
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'succeeded', 'failed')),
  report_status TEXT NOT NULL DEFAULT 'none' CHECK (report_status IN ('none', 'approved')), approved_by INTEGER,
  created_by INTEGER NOT NULL, created_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX ix_runs_hash ON runs (manifest_hash);
CREATE TABLE run_samples (run_id TEXT NOT NULL REFERENCES runs (id), sample_id TEXT NOT NULL REFERENCES samples (id), well TEXT NOT NULL, excluded_reason TEXT, PRIMARY KEY (run_id, sample_id));
CREATE TABLE run_steps (
  run_id TEXT NOT NULL REFERENCES runs (id), step_id TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('pending', 'running', 'succeeded', 'failed', 'skipped')),
  attempts INTEGER NOT NULL DEFAULT 0, not_before INTEGER, lease_until INTEGER, worker TEXT, started_at TEXT, finished_at TEXT, metrics TEXT, error TEXT,
  PRIMARY KEY (run_id, step_id)
);
CREATE TABLE results (run_id TEXT NOT NULL REFERENCES runs (id), sample_id TEXT NOT NULL REFERENCES samples (id), summary TEXT NOT NULL CHECK (json_valid(summary)), final INTEGER NOT NULL DEFAULT 0, superseded INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (run_id, sample_id));

CREATE TRIGGER samples_audit_insert AFTER INSERT ON samples BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('samples', NEW.id, 'insert', json_object('status', NEW.status, 'kind', NEW.kind), (SELECT actor FROM app_context));
END;
CREATE TRIGGER samples_audit_update AFTER UPDATE ON samples BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('samples', NEW.id, 'update', json_object('status', OLD.status, 'plate_id', OLD.plate_id, 'well', OLD.well), json_object('status', NEW.status, 'plate_id', NEW.plate_id, 'well', NEW.well, 'reason', NEW.disposed_reason), (SELECT actor FROM app_context));
END;
CREATE TRIGGER runs_audit_update AFTER UPDATE ON runs BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('runs', NEW.id, 'update', json_object('status', OLD.status, 'report', OLD.report_status), json_object('status', NEW.status, 'report', NEW.report_status), (SELECT actor FROM app_context));
END;
