-- 通信料金プランの請求と提案(telecom-plans)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- プラン。tiers = データ超過分の段階料金(JSON)、data_cap = 月額の上限(基本料 + データ超過の頭打ち)。データの単位は MB
CREATE TABLE plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, base INTEGER NOT NULL, included_mb INTEGER NOT NULL, tiers TEXT NOT NULL, data_cap INTEGER);
INSERT INTO plans (id, name, base, included_mb, tiers, data_cap) VALUES
  ('light', 'ライト(3GB)', 1000, 3000, '[{"upTo":null,"price":1,"per":2}]', NULL),
  ('standard', 'スタンダード(20GB)', 2800, 20000, '[{"upTo":null,"price":1}]', 6000),
  ('max', 'マックス(使い放題)', 4500, 1000000000, '[{"upTo":null,"price":0}]', NULL);
CREATE TABLE subscribers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_on TEXT NOT NULL, end_on TEXT);
-- プランの履歴。from_month 以降の請求に使う(変更は翌月から)
CREATE TABLE subscriber_plans (subscriber_id INTEGER NOT NULL REFERENCES subscribers (id), plan_id TEXT NOT NULL REFERENCES plans (id), from_month TEXT NOT NULL, PRIMARY KEY (subscriber_id, from_month));
CREATE TABLE data_usage (subscriber_id INTEGER NOT NULL REFERENCES subscribers (id), month TEXT NOT NULL, mb INTEGER NOT NULL CHECK (mb >= 0), PRIMARY KEY (subscriber_id, month));
CREATE TABLE calls (id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL REFERENCES subscribers (id), started_on TEXT NOT NULL, seconds INTEGER NOT NULL CHECK (seconds >= 0));
CREATE TABLE invoices (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, subscriber_id INTEGER NOT NULL REFERENCES subscribers (id), month TEXT NOT NULL, plan_id TEXT NOT NULL,
  base INTEGER NOT NULL, data_overage INTEGER NOT NULL, calls INTEGER NOT NULL, total INTEGER NOT NULL, capped INTEGER NOT NULL, UNIQUE (subscriber_id, month)
);
CREATE TRIGGER subscriber_plans_audit_insert AFTER INSERT ON subscriber_plans BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('subscriber_plans', NEW.subscriber_id || ':' || NEW.from_month, 'insert', NULL, json_object('plan_id', NEW.plan_id), (SELECT actor FROM app_context));
END;
