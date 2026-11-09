-- 士業向けの記帳代行(bookkeeping-agency)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE accounts (code TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')));
INSERT INTO accounts (code, name, type) VALUES ('bank', '普通預金', 'asset'), ('suspense_payment', '仮払金', 'asset'), ('suspense_receipt', '仮受金', 'liability'), ('sales', '売上高', 'revenue'), ('travel', '旅費交通費', 'expense'), ('comm', '通信費', 'expense'), ('supplies', '消耗品費', 'expense'), ('rent', '地代家賃', 'expense');
-- 顧問先。closed_through = この月(YYYY-MM)まで締め済み(それ以前の日付の明細・仕訳は変えない)
CREATE TABLE clients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, closed_through TEXT);
CREATE TABLE rules (client_id INTEGER NOT NULL REFERENCES clients (id), id TEXT NOT NULL, contains TEXT, regex TEXT, min_amount INTEGER, max_amount INTEGER, direction TEXT CHECK (direction IN ('out', 'in')), account TEXT NOT NULL REFERENCES accounts (code), priority INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (client_id, id));
CREATE TABLE statement_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES clients (id), date TEXT NOT NULL, description TEXT NOT NULL, amount INTEGER NOT NULL, balance INTEGER, imported_at TEXT NOT NULL);
-- 仕訳。suggested = 候補、confirmed = 確定、reversed = 取り消された確定(赤伝で打ち消し済み)。reverses = この仕訳が打ち消す元の ID
CREATE TABLE entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES clients (id), line_id INTEGER REFERENCES statement_lines (id), date TEXT NOT NULL, description TEXT NOT NULL,
  debit_account TEXT NOT NULL REFERENCES accounts (code), credit_account TEXT NOT NULL REFERENCES accounts (code), amount INTEGER NOT NULL CHECK (amount > 0), rule_id TEXT, needs_review INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('suggested', 'confirmed', 'reversed')), reverses INTEGER REFERENCES entries (id), confirmed_by INTEGER
);
CREATE TRIGGER entries_audit_update AFTER UPDATE ON entries BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('entries', NEW.id, 'update', json_object('status', OLD.status, 'debit', OLD.debit_account, 'credit', OLD.credit_account), json_object('status', NEW.status, 'debit', NEW.debit_account, 'credit', NEW.credit_account), (SELECT actor FROM app_context));
END;
