-- 監査手続検証エンジン（audit-verifier）の業務テーブル。rbac_schema.sql を先に適用する。
-- 方針: ① すべての業務テーブルに tenant_id を持たせ、複合外部キーで「他テナントの行を指す」ことを DB でも防ぐ
--       ② 入力・ルール・結果・スナップショットは追記のみ（更新・削除をトリガーで拒否）
--       ③ 重要な出来事は event_log（ハッシュチェーン）に残す。時刻はアプリが渡す（DB の now は使わない）

INSERT INTO roles (name) VALUES ('staff'), ('reviewer'), ('authority'), ('qc'), ('admin');

CREATE TABLE tenants (id TEXT PRIMARY KEY CHECK (id GLOB '[a-z0-9]*' AND length(id) <= 40), name TEXT NOT NULL);
CREATE TABLE user_tenants (
  user_id   INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,  -- 1 ユーザー 1 テナント（兼務は別アカウント）
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  qualified INTEGER NOT NULL DEFAULT 0 CHECK (qualified IN (0, 1))        -- 有資格者（レビューを承認できる）
);

CREATE TABLE reference_tables (  -- 承認済み参照表（借入先マスタ・手続セット）。版を固定して使い、更新は新しい版として積む
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  kind      TEXT NOT NULL CHECK (kind IN ('lender_master', 'procedure_sets')),
  version   TEXT NOT NULL,
  body_json TEXT NOT NULL CHECK (json_valid(body_json)),
  hash      TEXT NOT NULL,
  approved_by INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, kind, version)
);
CREATE TRIGGER reference_tables_no_update BEFORE UPDATE ON reference_tables BEGIN SELECT RAISE(ABORT, 'reference_tables is append-only'); END;
CREATE TRIGGER reference_tables_no_delete BEFORE DELETE ON reference_tables BEGIN SELECT RAISE(ABORT, 'reference_tables is append-only'); END;

CREATE TABLE cases (
  tenant_id  TEXT NOT NULL REFERENCES tenants (id),
  id         TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  title      TEXT NOT NULL,
  gate_mode  TEXT NOT NULL DEFAULT 'Hard' CHECK (gate_mode IN ('Soft', 'Hard')),
  package_id TEXT NOT NULL,
  lender_master_version TEXT NOT NULL,
  procedure_sets_version TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE case_inputs (  -- 正規化済み入力の版。更新せず、変わったら新しい版を積む
  tenant_id  TEXT NOT NULL,
  case_id    TEXT NOT NULL,
  version    INTEGER NOT NULL CHECK (version >= 1),
  input_json TEXT NOT NULL CHECK (json_valid(input_json)),  -- canonicalize 済みの文字列
  input_hash TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, case_id, version),
  FOREIGN KEY (tenant_id, case_id) REFERENCES cases (tenant_id, id)
);

CREATE TABLE rule_packages (
  tenant_id      TEXT NOT NULL REFERENCES tenants (id),
  id             TEXT NOT NULL,
  version        TEXT NOT NULL CHECK (version GLOB '[0-9]*.[0-9]*.[0-9]*'),
  effective_from TEXT NOT NULL CHECK (effective_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  body_json      TEXT NOT NULL CHECK (json_valid(body_json)),
  hash           TEXT NOT NULL,
  signature      TEXT NOT NULL,  -- HMAC-SHA256(署名鍵, hash)。署名鍵は DB と別に保管する
  change_class   TEXT NOT NULL CHECK (change_class IN ('initial', 'cosmetic', 'semantic')),
  created_by     INTEGER NOT NULL REFERENCES users (id),
  created_at     TEXT NOT NULL,
  PRIMARY KEY (tenant_id, id, version)
);

CREATE TABLE review_tasks (
  tenant_id     TEXT NOT NULL,
  case_id       TEXT NOT NULL,
  id            TEXT NOT NULL,
  item_id       TEXT NOT NULL,
  due_date      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'approved')),
  question      TEXT NOT NULL,
  answer        TEXT,
  answered_by   INTEGER REFERENCES users (id),
  approved_by   INTEGER REFERENCES users (id),
  approver_qualified INTEGER CHECK (approver_qualified IN (0, 1)),  -- 承認時点で有資格者だったか（後から資格が変わっても記録は変わらない）
  approved_at   TEXT,
  created_by    INTEGER NOT NULL REFERENCES users (id),
  created_at    TEXT NOT NULL,
  version       INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, case_id, id),
  FOREIGN KEY (tenant_id, case_id) REFERENCES cases (tenant_id, id),
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND approver_qualified IS NOT NULL AND answer IS NOT NULL)),
  CHECK (approved_by IS NULL OR approved_by <> answered_by)  -- 回答者と承認者は別人
);

CREATE TABLE runs (
  tenant_id       TEXT NOT NULL,
  id              INTEGER NOT NULL UNIQUE,  -- アプリが採番（テナント内で連番ではなく全体で一意）
  case_id         TEXT NOT NULL,
  input_version   INTEGER NOT NULL,
  package_id      TEXT NOT NULL,
  package_version TEXT NOT NULL,
  package_hash    TEXT NOT NULL,
  kernel_version  TEXT NOT NULL,
  result_json     TEXT NOT NULL CHECK (json_valid(result_json)),
  result_hash     TEXT NOT NULL,
  overall         TEXT NOT NULL CHECK (overall IN ('Passed', 'Failed', 'Hold')),
  created_by      INTEGER NOT NULL REFERENCES users (id),
  created_at      TEXT NOT NULL,
  frozen_at       TEXT,
  frozen_by       INTEGER REFERENCES users (id),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, case_id, input_version) REFERENCES case_inputs (tenant_id, case_id, version),
  FOREIGN KEY (tenant_id, package_id, package_version) REFERENCES rule_packages (tenant_id, id, version)
);
CREATE INDEX idx_runs_case ON runs (tenant_id, case_id, id);

CREATE TABLE snapshots (  -- 凍結: 入力・ルール全文・結果をひとまとめにして残す（後日同じ条件で再実行できる）
  tenant_id   TEXT NOT NULL,
  run_id      INTEGER NOT NULL,
  bundle_json TEXT NOT NULL CHECK (json_valid(bundle_json)),
  bundle_hash TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (tenant_id, run_id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES runs (tenant_id, id)
);

CREATE TABLE reruns (
  tenant_id TEXT NOT NULL,
  id        INTEGER NOT NULL UNIQUE,
  run_id    INTEGER NOT NULL,
  package_version TEXT NOT NULL,
  identical INTEGER NOT NULL CHECK (identical IN (0, 1)),
  diff_json TEXT NOT NULL CHECK (json_valid(diff_json)),
  result_hash TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES runs (tenant_id, id)
);

CREATE TABLE gate_exceptions (  -- Hard ゲートの権限者例外。特定の実行（結果ハッシュ）に紐づく: 入力が変われば無効
  tenant_id   TEXT NOT NULL,
  id          INTEGER NOT NULL UNIQUE,
  run_id      INTEGER NOT NULL,
  result_hash TEXT NOT NULL,
  authority_user_id INTEGER NOT NULL REFERENCES users (id),
  reason      TEXT NOT NULL CHECK (length(trim(reason)) >= 5),
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  revoked_at  TEXT,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES runs (tenant_id, id),
  CHECK (expires_at > created_at)
);

CREATE TABLE submissions (
  tenant_id TEXT NOT NULL,
  id        INTEGER NOT NULL UNIQUE,
  run_id    INTEGER NOT NULL,
  decision  TEXT NOT NULL CHECK (decision IN ('Allow', 'AllowWithConfirmation', 'ExceptionApproved')),
  confirmed_by INTEGER REFERENCES users (id),
  exception_id INTEGER,
  submitted_by INTEGER NOT NULL REFERENCES users (id),
  at        TEXT NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES runs (tenant_id, id),
  CHECK (decision <> 'AllowWithConfirmation' OR confirmed_by IS NOT NULL),
  CHECK (decision <> 'ExceptionApproved' OR exception_id IS NOT NULL)
);

-- ---- 追記のみ -------------------------------------------------------------
CREATE TRIGGER case_inputs_no_update BEFORE UPDATE ON case_inputs BEGIN SELECT RAISE(ABORT, 'case_inputs is append-only'); END;
CREATE TRIGGER case_inputs_no_delete BEFORE DELETE ON case_inputs BEGIN SELECT RAISE(ABORT, 'case_inputs is append-only'); END;
CREATE TRIGGER rule_packages_no_update BEFORE UPDATE ON rule_packages BEGIN SELECT RAISE(ABORT, 'rule_packages is append-only'); END;
CREATE TRIGGER rule_packages_no_delete BEFORE DELETE ON rule_packages BEGIN SELECT RAISE(ABORT, 'rule_packages is append-only'); END;
CREATE TRIGGER snapshots_no_update BEFORE UPDATE ON snapshots BEGIN SELECT RAISE(ABORT, 'snapshots is append-only'); END;
CREATE TRIGGER snapshots_no_delete BEFORE DELETE ON snapshots BEGIN SELECT RAISE(ABORT, 'snapshots is append-only'); END;
CREATE TRIGGER reruns_no_update BEFORE UPDATE ON reruns BEGIN SELECT RAISE(ABORT, 'reruns is append-only'); END;
CREATE TRIGGER reruns_no_delete BEFORE DELETE ON reruns BEGIN SELECT RAISE(ABORT, 'reruns is append-only'); END;
CREATE TRIGGER submissions_no_update BEFORE UPDATE ON submissions BEGIN SELECT RAISE(ABORT, 'submissions is append-only'); END;
CREATE TRIGGER submissions_no_delete BEFORE DELETE ON submissions BEGIN SELECT RAISE(ABORT, 'submissions is append-only'); END;
-- 実行結果は変更不可。変えられるのは「凍結」の記録（frozen_at / frozen_by を 1 回だけ）
CREATE TRIGGER runs_immutable BEFORE UPDATE ON runs
WHEN NEW.result_json IS NOT OLD.result_json OR NEW.result_hash IS NOT OLD.result_hash OR NEW.overall IS NOT OLD.overall OR NEW.input_version IS NOT OLD.input_version
  OR NEW.package_version IS NOT OLD.package_version OR NEW.package_hash IS NOT OLD.package_hash OR NEW.kernel_version IS NOT OLD.kernel_version OR NEW.case_id IS NOT OLD.case_id
  OR (OLD.frozen_at IS NOT NULL AND (NEW.frozen_at IS NOT OLD.frozen_at OR NEW.frozen_by IS NOT OLD.frozen_by))
BEGIN SELECT RAISE(ABORT, 'runs are immutable'); END;
CREATE TRIGGER runs_no_delete BEFORE DELETE ON runs BEGIN SELECT RAISE(ABORT, 'runs are append-only'); END;
-- 例外承認は有効期限・理由・承認者を変えられない（取り消し revoked_at の記録だけ可）
CREATE TRIGGER gate_exceptions_immutable BEFORE UPDATE ON gate_exceptions
WHEN NEW.expires_at IS NOT OLD.expires_at OR NEW.reason IS NOT OLD.reason OR NEW.authority_user_id IS NOT OLD.authority_user_id OR NEW.run_id IS NOT OLD.run_id OR NEW.result_hash IS NOT OLD.result_hash OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NOT OLD.revoked_at)
BEGIN SELECT RAISE(ABORT, 'gate_exceptions are immutable'); END;
CREATE TRIGGER gate_exceptions_no_delete BEFORE DELETE ON gate_exceptions BEGIN SELECT RAISE(ABORT, 'gate_exceptions are append-only'); END;
-- 承認済みのレビューは変更できない
CREATE TRIGGER review_tasks_approved_final BEFORE UPDATE ON review_tasks WHEN OLD.status = 'approved' BEGIN SELECT RAISE(ABORT, 'approved review is final'); END;
CREATE TRIGGER review_tasks_no_delete BEFORE DELETE ON review_tasks BEGIN SELECT RAISE(ABORT, 'review_tasks is append-only'); END;

-- ---- 改ざん検知つき履歴（ハッシュチェーン） -----------------------------------
CREATE TABLE event_log (
  tenant_id TEXT NOT NULL,
  seq       INTEGER NOT NULL CHECK (seq >= 1),
  at        TEXT NOT NULL,
  actor     TEXT NOT NULL,
  type      TEXT NOT NULL,
  subject   TEXT NOT NULL,
  payload   TEXT NOT NULL CHECK (json_valid(payload)),
  prev_hash TEXT NOT NULL,
  hash      TEXT NOT NULL,
  PRIMARY KEY (tenant_id, seq)
);
CREATE TRIGGER event_log_no_update BEFORE UPDATE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
CREATE TRIGGER event_log_no_delete BEFORE DELETE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
-- 連番の飛び・前の記録とのつながりの不整合は DB でも拒否する（ハッシュそのものの検証はアプリ側 verifyChain）
CREATE TRIGGER event_log_chain_check BEFORE INSERT ON event_log
WHEN NEW.seq <> COALESCE((SELECT MAX(seq) FROM event_log WHERE tenant_id = NEW.tenant_id), 0) + 1
  OR NEW.prev_hash <> COALESCE((SELECT hash FROM event_log WHERE tenant_id = NEW.tenant_id AND seq = NEW.seq - 1), 'sha256:genesis')
BEGIN SELECT RAISE(ABORT, 'event_log chain broken'); END;
