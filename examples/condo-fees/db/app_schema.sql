-- マンション管理組合の管理費・修繕積立金(condo-fees)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 管理規約の定め。late_rate = 滞納の遅延損害金の年率(規約で定める。民法の法定利率は 3%)、grace_days = 猶予日数
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('late_rate', '0.146'), ('grace_days', '0'), ('dunning_cost', '500');
CREATE TABLE units (
  id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL UNIQUE, owner TEXT NOT NULL,
  mgmt_fee INTEGER NOT NULL CHECK (mgmt_fee >= 0), reserve_fee INTEGER NOT NULL CHECK (reserve_fee >= 0), active INTEGER NOT NULL DEFAULT 1
);
-- 月ごとの請求(債務)。principal は残っている元本。fee_from は損害金を計算済みの日
CREATE TABLE debts (
  id TEXT PRIMARY KEY, unit_id INTEGER NOT NULL REFERENCES units (id), month TEXT NOT NULL, due_on TEXT NOT NULL,
  principal_total INTEGER NOT NULL, principal INTEGER NOT NULL CHECK (principal >= 0), costs INTEGER NOT NULL DEFAULT 0 CHECK (costs >= 0),
  unpaid_fee INTEGER NOT NULL DEFAULT 0 CHECK (unpaid_fee >= 0), fee_from TEXT, dunned_on TEXT,
  UNIQUE (unit_id, month)
);
CREATE TABLE payments (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, unit_id INTEGER NOT NULL REFERENCES units (id), reference TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL CHECK (amount > 0), paid_on TEXT NOT NULL, applied INTEGER NOT NULL, overpaid INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE payment_lines (payment_id TEXT NOT NULL REFERENCES payments (id), debt_id TEXT NOT NULL REFERENCES debts (id), paid_costs INTEGER NOT NULL, paid_fee INTEGER NOT NULL, paid_principal INTEGER NOT NULL);
-- 払いすぎ(前払い)。次の請求に充てる
CREATE TABLE credits (unit_id INTEGER PRIMARY KEY REFERENCES units (id), amount INTEGER NOT NULL CHECK (amount >= 0));
CREATE TRIGGER debts_audit_update AFTER UPDATE ON debts BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('debts', NEW.id, 'update',
    json_object('principal', OLD.principal, 'costs', OLD.costs, 'unpaid_fee', OLD.unpaid_fee), json_object('principal', NEW.principal, 'costs', NEW.costs, 'unpaid_fee', NEW.unpaid_fee), (SELECT actor FROM app_context));
END;
