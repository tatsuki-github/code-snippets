-- einvoice-gateway。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('sales'), ('accounting'), ('ap'), ('admin');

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

-- 自社の情報(1 行)。請求書の売り手はここから作る(利用者が自由に書き換えられないようにする)
CREATE TABLE company (
  id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, tax_id TEXT NOT NULL CHECK (tax_id GLOB 'T[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  endpoint_scheme TEXT NOT NULL CHECK (endpoint_scheme IN ('0188', '0221')), endpoint_id TEXT NOT NULL, street TEXT, city TEXT, postal_code TEXT
);
CREATE TRIGGER company_audit AFTER UPDATE ON company BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('company', '1', 'update', json_object('name', OLD.name, 'tax_id', OLD.tax_id), json_object('name', NEW.name, 'tax_id', NEW.tax_id), (SELECT actor FROM app_context WHERE id = 1));
END;

-- 国税庁の公表サイトの照会結果の控え
CREATE TABLE invoice_registry (digits TEXT PRIMARY KEY CHECK (digits GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'), registered_on TEXT NOT NULL, revoked_on TEXT, checked_at TEXT NOT NULL);

-- 発行した請求書(XML と内容は発行後に変更できない)
CREATE TABLE outbound (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'sent', 'delivered', 'failed')),
  created_by INTEGER NOT NULL REFERENCES users (id), issue_date TEXT NOT NULL, buyer_name TEXT NOT NULL, buyer_address TEXT NOT NULL, total INTEGER NOT NULL, tax_total INTEGER NOT NULL,
  xml TEXT NOT NULL, sha256 TEXT NOT NULL, issued_at TEXT NOT NULL, message_id TEXT, sent_at TEXT, attempts INTEGER NOT NULL DEFAULT 0, failure TEXT
);
CREATE TRIGGER outbound_immutable BEFORE UPDATE OF number, issue_date, buyer_name, buyer_address, total, tax_total, xml, sha256, created_by ON outbound BEGIN SELECT RAISE(ABORT, 'issued invoices are immutable'); END;
CREATE TRIGGER outbound_no_delete BEFORE DELETE ON outbound BEGIN SELECT RAISE(ABORT, 'issued invoices cannot be deleted'); END;
CREATE TRIGGER outbound_audit AFTER UPDATE OF status ON outbound BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('outbound', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context WHERE id = 1));
END;

-- 受け取った請求書(原本の XML は変更・削除できない)
CREATE TABLE inbound (
  id INTEGER PRIMARY KEY, sha256 TEXT NOT NULL UNIQUE, seller_tax_id TEXT NOT NULL, seller_name TEXT NOT NULL, number TEXT NOT NULL, issue_date TEXT NOT NULL,
  total INTEGER NOT NULL, tax_total INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('received', 'invalid', 'accepted', 'rejected')),
  issues TEXT NOT NULL CHECK (json_valid(issues)), ref_date TEXT NOT NULL, registry_check TEXT NOT NULL, xml TEXT NOT NULL, received_at TEXT NOT NULL, decided_by INTEGER REFERENCES users (id), decided_at TEXT, note TEXT,
  UNIQUE (seller_tax_id, number)
);
CREATE INDEX inbound_search ON inbound (issue_date, total);
CREATE TRIGGER inbound_immutable BEFORE UPDATE OF sha256, seller_tax_id, number, issue_date, ref_date, total, xml, issues ON inbound BEGIN SELECT RAISE(ABORT, 'received invoices are immutable'); END;
CREATE TRIGGER inbound_no_delete BEFORE DELETE ON inbound BEGIN SELECT RAISE(ABORT, 'received invoices cannot be deleted'); END;
CREATE TRIGGER inbound_audit AFTER UPDATE OF status ON inbound BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('inbound', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'decided_by', NEW.decided_by), (SELECT actor FROM app_context WHERE id = 1));
END;
