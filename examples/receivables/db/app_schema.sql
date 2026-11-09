-- 売掛金の債権管理(receivables)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
CREATE TABLE claims (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers (id), amount INTEGER NOT NULL CHECK (amount > 0),
  due_on TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0 AND balance <= amount),
  status TEXT NOT NULL CHECK (status IN ('open', 'paid', 'written_off')), written_off_reason TEXT, created_at TEXT NOT NULL
);
-- 時効に関わる出来事(承認=一部の弁済、催告、訴訟、終了、確定判決)
CREATE TABLE claim_events (id INTEGER PRIMARY KEY AUTOINCREMENT, claim_id TEXT NOT NULL REFERENCES claims (id), kind TEXT NOT NULL CHECK (kind IN ('acknowledge', 'demand', 'suit', 'suit_ended', 'judgment')), on_date TEXT NOT NULL, note TEXT);
CREATE TABLE payments (id TEXT PRIMARY KEY, claim_id TEXT NOT NULL REFERENCES claims (id), amount INTEGER NOT NULL CHECK (amount > 0), paid_on TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TRIGGER claims_audit_update AFTER UPDATE ON claims BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('claims', NEW.id, 'update',
    json_object('balance', OLD.balance, 'status', OLD.status), json_object('balance', NEW.balance, 'status', NEW.status), (SELECT actor FROM app_context));
END;
