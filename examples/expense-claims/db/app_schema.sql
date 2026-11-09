-- expense-claims。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('employee'), ('approver'), ('accounting'), ('admin');

-- 連番(書類番号)・冪等キー・改ざん検知つきの記録(部品の SQL と同じ)
CREATE TABLE IF NOT EXISTS sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE TABLE event_log (
  tenant_id TEXT NOT NULL, seq INTEGER NOT NULL CHECK (seq >= 1), at TEXT NOT NULL, actor TEXT NOT NULL, type TEXT NOT NULL, subject TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)), prev_hash TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (tenant_id, seq)
);
CREATE TRIGGER event_log_no_update BEFORE UPDATE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
CREATE TRIGGER event_log_no_delete BEFORE DELETE ON event_log BEGIN SELECT RAISE(ABORT, 'event_log is append-only'); END;
CREATE TRIGGER event_log_chain_check BEFORE INSERT ON event_log
WHEN NEW.seq <> COALESCE((SELECT MAX(seq) FROM event_log WHERE tenant_id = NEW.tenant_id), 0) + 1
  OR NEW.prev_hash <> COALESCE((SELECT hash FROM event_log WHERE tenant_id = NEW.tenant_id AND seq = NEW.seq - 1), 'sha256:genesis')
BEGIN SELECT RAISE(ABORT, 'event_log chain broken'); END;

-- 国税庁の公表サイトの照会結果の控え(登録日・失効日)
CREATE TABLE invoice_registry (digits TEXT PRIMARY KEY CHECK (digits GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'), registered_on TEXT NOT NULL, revoked_on TEXT, checked_at TEXT NOT NULL);

-- 仮払(requested → issued → settled)
CREATE TABLE advances (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id), amount INTEGER NOT NULL CHECK (amount > 0), purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'issued', 'settled')), issued_on TEXT, settled_claim_id INTEGER
);
CREATE TRIGGER advances_audit_update AFTER UPDATE OF status ON advances BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('advances', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context WHERE id = 1));
END;

CREATE TABLE claims (
  id INTEGER PRIMARY KEY, number TEXT UNIQUE, user_id INTEGER NOT NULL REFERENCES users (id), title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'paid')),
  advance_id INTEGER REFERENCES advances (id), submitted_at TEXT, decided_by INTEGER REFERENCES users (id), decided_at TEXT, decision_note TEXT,
  total INTEGER NOT NULL DEFAULT 0, paid_batch_id INTEGER
);
CREATE UNIQUE INDEX claims_advance_unique ON claims (advance_id) WHERE advance_id IS NOT NULL;
CREATE INDEX claims_user ON claims (user_id, status);
CREATE TRIGGER claims_audit_update AFTER UPDATE OF status, decided_by, total ON claims BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('claims', NEW.id, 'update', json_object('status', OLD.status, 'total', OLD.total), json_object('status', NEW.status, 'total', NEW.total, 'decided_by', NEW.decided_by), (SELECT actor FROM app_context WHERE id = 1));
END;

CREATE TABLE claim_lines (
  id INTEGER PRIMARY KEY, claim_id INTEGER NOT NULL REFERENCES claims (id), date TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
  vendor TEXT NOT NULL DEFAULT '', invoice_no TEXT, amount INTEGER NOT NULL CHECK (amount > 0), rate INTEGER NOT NULL CHECK (rate IN (10, 8, 0)),
  attendees INTEGER CHECK (attendees IS NULL OR attendees >= 1), receipt_sha256 TEXT CHECK (receipt_sha256 IS NULL OR receipt_sha256 GLOB 'sha256:????????????????????????????????????????????????????????????????'),
  account TEXT NOT NULL, tax INTEGER NOT NULL DEFAULT 0, basis TEXT NOT NULL DEFAULT 'none', pct INTEGER NOT NULL DEFAULT 0, deductible INTEGER NOT NULL DEFAULT 0, reasons TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX claim_lines_claim ON claim_lines (claim_id);
CREATE INDEX claim_lines_search ON claim_lines (date, amount);
-- 同じ領収書の画像(ハッシュ)は 1 回しか使えない(二重申請の防止)
CREATE UNIQUE INDEX claim_lines_receipt_unique ON claim_lines (receipt_sha256) WHERE receipt_sha256 IS NOT NULL;
CREATE TRIGGER claim_lines_audit_insert AFTER INSERT ON claim_lines BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('claim_lines', NEW.id, 'insert', json_object('claim_id', NEW.claim_id, 'date', NEW.date, 'amount', NEW.amount, 'category', NEW.category), (SELECT actor FROM app_context WHERE id = 1));
END;
CREATE TRIGGER claim_lines_audit_delete AFTER DELETE ON claim_lines BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, actor) VALUES ('claim_lines', OLD.id, 'delete', json_object('claim_id', OLD.claim_id, 'date', OLD.date, 'amount', OLD.amount, 'category', OLD.category), (SELECT actor FROM app_context WHERE id = 1));
END;

CREATE TABLE payment_batches (id INTEGER PRIMARY KEY, pay_date TEXT NOT NULL, created_by INTEGER NOT NULL REFERENCES users (id), created_at TEXT NOT NULL, total INTEGER NOT NULL, detail TEXT NOT NULL CHECK (json_valid(detail)));
CREATE TRIGGER payment_batches_no_update BEFORE UPDATE ON payment_batches BEGIN SELECT RAISE(ABORT, 'payment_batches is append-only'); END;
CREATE TRIGGER payment_batches_no_delete BEFORE DELETE ON payment_batches BEGIN SELECT RAISE(ABORT, 'payment_batches is append-only'); END;
