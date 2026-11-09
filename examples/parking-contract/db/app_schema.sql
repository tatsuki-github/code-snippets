-- 月極駐車場の契約管理(parking-contract)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('staff');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 管理会社(オーナー側)。管理手数料は万分率(500 = 5%)、送金時の振込手数料は円
CREATE TABLE companies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, fee_bps INTEGER NOT NULL CHECK (fee_bps BETWEEN 0 AND 10000), transfer_fee INTEGER NOT NULL DEFAULT 0 CHECK (transfer_fee >= 0));
CREATE TABLE lots (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL REFERENCES companies (id), name TEXT NOT NULL);
CREATE TABLE spaces (id INTEGER PRIMARY KEY, lot_id INTEGER NOT NULL REFERENCES lots (id), label TEXT NOT NULL, monthly_rent INTEGER NOT NULL CHECK (monthly_rent >= 0), unusable INTEGER NOT NULL DEFAULT 0, UNIQUE (lot_id, label));
CREATE TABLE contracts (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, space_id INTEGER NOT NULL REFERENCES spaces (id), customer_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied', 'active', 'cancel_requested', 'ended', 'withdrawn')),
  -- 申込時点の月額を固定する(区画の料金を改定しても既存の契約は変えない)
  monthly_rent INTEGER NOT NULL, start_on TEXT NOT NULL, end_on TEXT, cancel_requested_on TEXT, created_at TEXT NOT NULL,
  CHECK (end_on IS NULL OR end_on >= start_on)
);
-- 請求(月ごと)。initial は初回(初月日割り + 翌月分)、monthly は月次、refund は解約による前払い分の返金(負の金額)
CREATE TABLE charges (
  id INTEGER PRIMARY KEY, contract_id TEXT NOT NULL REFERENCES contracts (id), month TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('initial', 'monthly', 'refund')),
  amount INTEGER NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('unpaid', 'paid', 'void')), paid_on TEXT,
  UNIQUE (contract_id, month, kind)
);
CREATE TABLE remittances (id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, company_id INTEGER NOT NULL REFERENCES companies (id), month TEXT NOT NULL, gross INTEGER NOT NULL, fee INTEGER NOT NULL, transfer_fee INTEGER NOT NULL, net INTEGER NOT NULL, created_at TEXT NOT NULL);
-- 1 つの入金は 1 回だけ送金に含める
CREATE TABLE remittance_lines (remittance_id INTEGER NOT NULL REFERENCES remittances (id), charge_id INTEGER NOT NULL UNIQUE REFERENCES charges (id));
CREATE TRIGGER contracts_audit_update AFTER UPDATE ON contracts BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('contracts', NEW.id, 'update', json_object('status', OLD.status, 'end_on', OLD.end_on), json_object('status', NEW.status, 'end_on', NEW.end_on), (SELECT actor FROM app_context));
END;
