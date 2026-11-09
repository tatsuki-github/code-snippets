-- 決済の突合(pay-recon)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 自社の台帳。amount は返金がマイナス。date_jst は日本時間の暦の日付(決済会社の UTC の時刻と日付がずれても、この日付で数える)
CREATE TABLE ledger (id TEXT PRIMARY KEY, charge_id TEXT NOT NULL UNIQUE, order_id TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('sale', 'refund')), amount INTEGER NOT NULL, occurred_at TEXT NOT NULL, date_jst TEXT NOT NULL);
CREATE TABLE settlement_files (hash TEXT PRIMARY KEY, name TEXT NOT NULL, rows INTEGER NOT NULL, imported_at TEXT NOT NULL);
CREATE TABLE settlements (
  id TEXT PRIMARY KEY, file_hash TEXT NOT NULL REFERENCES settlement_files (hash), line_no INTEGER NOT NULL, charge_id TEXT NOT NULL, order_id TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('sale', 'refund')),
  amount INTEGER NOT NULL, fee INTEGER NOT NULL CHECK (fee >= 0), occurred_at TEXT NOT NULL, date_jst TEXT NOT NULL, payout_id TEXT
);
CREATE INDEX settlements_charge ON settlements (charge_id);
CREATE TABLE reconciliations (id TEXT PRIMARY KEY, from_on TEXT NOT NULL, to_on TEXT NOT NULL, created_at TEXT NOT NULL, summary TEXT NOT NULL);
CREATE TABLE recon_items (id INTEGER PRIMARY KEY AUTOINCREMENT, recon_id TEXT NOT NULL REFERENCES reconciliations (id), kind TEXT NOT NULL, ours TEXT, theirs TEXT, diff INTEGER, detail TEXT, resolved_note TEXT, resolved_at TEXT);
CREATE TABLE payouts (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, paid_on TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TRIGGER recon_items_audit_update AFTER UPDATE ON recon_items BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('recon_items', NEW.id, 'update', json_object('resolved_note', OLD.resolved_note), json_object('resolved_note', NEW.resolved_note), (SELECT actor FROM app_context));
END;
