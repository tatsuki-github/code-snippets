-- カードの分割払い・リボ払い(card-installment)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 分割の回数ごとの手数料率(年率)。late_rate = 支払いが遅れたときの遅延損害金の年率
CREATE TABLE plans (months INTEGER PRIMARY KEY, annual_rate REAL NOT NULL);
INSERT INTO plans (months, annual_rate) VALUES (3, 0), (6, 0.12), (12, 0.135), (24, 0.145);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- closing_day = 締め日、pay_day = 翌月の支払日(休日なら次の営業日)、revolving_rate = リボの手数料率(年率)
INSERT INTO settings (key, value) VALUES ('closing_day', '15'), ('pay_day', '10'), ('revolving_rate', '0.15'), ('late_rate', '0.146');
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
CREATE TABLE contracts (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers (id), kind TEXT NOT NULL CHECK (kind IN ('installment', 'revolving')),
  amount INTEGER NOT NULL CHECK (amount > 0), months INTEGER NOT NULL, annual_rate REAL NOT NULL, apr REAL NOT NULL, purchased_on TEXT NOT NULL, first_pay_month TEXT NOT NULL, created_at TEXT NOT NULL
);
-- 返済予定の 1 回分。pay_month = その回を請求する月(支払日の属する月)
CREATE TABLE installments (contract_id TEXT NOT NULL REFERENCES contracts (id), no INTEGER NOT NULL, pay_month TEXT NOT NULL, payment INTEGER NOT NULL, principal INTEGER NOT NULL, interest INTEGER NOT NULL, balance INTEGER NOT NULL, PRIMARY KEY (contract_id, no));
-- 月ごとの請求(お客様 1 人 1 通)。principal = 請求額から未払いの残り、unpaid_fee/fee_from = 遅延損害金の持ち越し
CREATE TABLE statements (
  id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers (id), pay_month TEXT NOT NULL, due_on TEXT NOT NULL, total INTEGER NOT NULL, principal INTEGER NOT NULL CHECK (principal >= 0),
  unpaid_fee INTEGER NOT NULL DEFAULT 0, fee_from TEXT, UNIQUE (customer_id, pay_month)
);
CREATE TABLE statement_payments (id TEXT PRIMARY KEY, statement_id TEXT NOT NULL REFERENCES statements (id), reference TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, paid_on TEXT NOT NULL, paid_fee INTEGER NOT NULL, paid_principal INTEGER NOT NULL, overpaid INTEGER NOT NULL);
CREATE TRIGGER statements_audit_update AFTER UPDATE ON statements BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('statements', NEW.id, 'update', json_object('principal', OLD.principal, 'unpaid_fee', OLD.unpaid_fee), json_object('principal', NEW.principal, 'unpaid_fee', NEW.unpaid_fee), (SELECT actor FROM app_context));
END;
