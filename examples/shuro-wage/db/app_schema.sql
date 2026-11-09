-- 就労継続支援 B 型の工賃(shuro-wage)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- min_wage = 最低工賃月額、unit = 支払い単位(円)。運営基準・事業所の規程で決まる
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('min_wage', '3000'), ('unit', '10');
CREATE TABLE members (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE attendance (member_id INTEGER NOT NULL REFERENCES members (id), date TEXT NOT NULL, minutes INTEGER NOT NULL CHECK (minutes > 0 AND minutes <= 720), PRIMARY KEY (member_id, date));
-- 生産活動の収入と必要経費(月ごと)
CREATE TABLE entries (id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')), amount INTEGER NOT NULL CHECK (amount > 0), memo TEXT, created_at TEXT NOT NULL);
-- 月次の締め。締めたあとは出席・収支を変えられない。carryover = 支払い単位に満たず来月へ繰り越す端数
CREATE TABLE closings (month TEXT PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('closed')), income INTEGER NOT NULL, expense INTEGER NOT NULL, pool INTEGER NOT NULL, shortfall INTEGER NOT NULL, carryover INTEGER NOT NULL, closed_at TEXT NOT NULL);
CREATE TABLE wages (month TEXT NOT NULL REFERENCES closings (month), member_id INTEGER NOT NULL REFERENCES members (id), minutes INTEGER NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY (month, member_id));
CREATE TRIGGER closings_audit_insert AFTER INSERT ON closings BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('closings', NEW.month, 'insert', NULL, json_object('pool', NEW.pool, 'shortfall', NEW.shortfall, 'carryover', NEW.carryover), (SELECT actor FROM app_context));
END;
