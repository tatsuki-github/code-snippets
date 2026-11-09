-- 自動車保険の契約・解約・更新(auto-insurance)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 保険期間は start_on から end_on まで(end_on を含む、1 年)。grade = ノンフリート等級、premium = 等級の係数をかけた年間保険料
CREATE TABLE policies (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, insured TEXT NOT NULL, start_on TEXT NOT NULL, end_on TEXT NOT NULL, grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 20),
  base_premium INTEGER NOT NULL, premium INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('active', 'cancelled', 'renewed')), previous_id TEXT REFERENCES policies (id),
  cancelled_on TEXT, refund INTEGER, created_at TEXT NOT NULL
);
CREATE TABLE claims (id INTEGER PRIMARY KEY AUTOINCREMENT, policy_id TEXT NOT NULL REFERENCES policies (id), kind TEXT NOT NULL CHECK (kind IN ('three', 'one', 'nocount')), occurred_on TEXT NOT NULL);
CREATE TRIGGER policies_audit_update AFTER UPDATE ON policies BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('policies', NEW.id, 'update', json_object('status', OLD.status, 'refund', OLD.refund), json_object('status', NEW.status, 'refund', NEW.refund), (SELECT actor FROM app_context));
END;
