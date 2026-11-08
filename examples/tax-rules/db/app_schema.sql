-- 税制パラメータ管理(tax-rules)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('accountant'), ('approver');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);

-- 施行日つきの設定の「版」。追記専用(過去の計算を再現するため、更新・削除は禁止)
CREATE TABLE params (
  kind TEXT NOT NULL CHECK (kind IN ('consumption', 'insurance')), valid_from TEXT NOT NULL CHECK (valid_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  value TEXT NOT NULL CHECK (json_valid(value)), source TEXT NOT NULL, proposal_id TEXT, created_at TEXT NOT NULL, PRIMARY KEY (kind, valid_from)
);
CREATE TRIGGER params_no_update BEFORE UPDATE ON params BEGIN SELECT RAISE(ABORT, 'params are append-only'); END;
CREATE TRIGGER params_no_delete BEFORE DELETE ON params BEGIN SELECT RAISE(ABORT, 'params are append-only'); END;

-- 改正の提案 → 影響の確認 → 承認 → 適用
CREATE TABLE proposals (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, valid_from TEXT NOT NULL, value TEXT NOT NULL CHECK (json_valid(value)), source TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'rejected')), proposed_by INTEGER NOT NULL, decided_by INTEGER, decided_at TEXT, impact_hash TEXT, reason TEXT, created_at TEXT NOT NULL
);

-- 計算の記録(確定した結果。後から書き換えない)。使った版(params_used)を残すので、いつでも同じ結果を再現できる
CREATE TABLE calcs (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, tenant TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('invoice', 'subscription', 'insurance')),
  basis_from TEXT NOT NULL, basis_to TEXT NOT NULL, input TEXT NOT NULL CHECK (json_valid(input)), result TEXT NOT NULL CHECK (json_valid(result)), result_hash TEXT NOT NULL,
  params_used TEXT NOT NULL CHECK (json_valid(params_used)), created_by INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX ix_calcs_type_to ON calcs (type, basis_to);
CREATE TRIGGER calcs_no_update BEFORE UPDATE ON calcs BEGIN SELECT RAISE(ABORT, 'calcs are immutable'); END;
CREATE TRIGGER calcs_no_delete BEFORE DELETE ON calcs BEGIN SELECT RAISE(ABORT, 'calcs are immutable'); END;

-- 改正で結果が変わる計算への「差額の調整」(元の計算は残し、差額を別の行で持つ)
CREATE TABLE adjustments (
  id INTEGER PRIMARY KEY, calc_id TEXT NOT NULL REFERENCES calcs (id), proposal_id TEXT NOT NULL REFERENCES proposals (id),
  before_total INTEGER NOT NULL, after_total INTEGER NOT NULL, tax_delta INTEGER NOT NULL, after_result TEXT NOT NULL CHECK (json_valid(after_result)), created_at TEXT NOT NULL,
  UNIQUE (calc_id, proposal_id)
);
CREATE TRIGGER adjustments_no_update BEFORE UPDATE ON adjustments BEGIN SELECT RAISE(ABORT, 'adjustments are immutable'); END;
CREATE TRIGGER adjustments_no_delete BEFORE DELETE ON adjustments BEGIN SELECT RAISE(ABORT, 'adjustments are immutable'); END;

CREATE TRIGGER proposals_audit_update AFTER UPDATE ON proposals BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('proposals', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'reason', NEW.reason), (SELECT actor FROM app_context));
END;
