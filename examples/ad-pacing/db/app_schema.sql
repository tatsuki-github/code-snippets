-- 広告配信の予算ペーシング(ad-pacing)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- daily_budget = 1 日の予算(円)。total_budget があれば期間全体の予算(start_on〜end_on)から日ごとの額を決める。hour_weights = 0〜23 時台の配信量の重み(JSON)
CREATE TABLE campaigns (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, daily_budget INTEGER, total_budget INTEGER, start_on TEXT NOT NULL, end_on TEXT NOT NULL, hour_weights TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  CHECK ((daily_budget IS NOT NULL) <> (total_budget IS NOT NULL))
);
CREATE TABLE spend (campaign_id TEXT NOT NULL REFERENCES campaigns (id), date_jst TEXT NOT NULL, spent INTEGER NOT NULL DEFAULT 0 CHECK (spent >= 0), PRIMARY KEY (campaign_id, date_jst));
-- 配信の判断の記録。request_id が同じなら同じ判断を返し、二重に課金しない
CREATE TABLE decisions (campaign_id TEXT NOT NULL REFERENCES campaigns (id), request_id TEXT NOT NULL, date_jst TEXT NOT NULL, cost INTEGER NOT NULL, served INTEGER NOT NULL, reason TEXT NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL, PRIMARY KEY (campaign_id, request_id));
CREATE TRIGGER campaigns_audit_update AFTER UPDATE ON campaigns BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('campaigns', NEW.id, 'update', json_object('active', OLD.active), json_object('active', NEW.active), (SELECT actor FROM app_context));
END;
