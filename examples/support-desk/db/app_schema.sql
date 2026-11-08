-- 問い合わせ管理(support-desk)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('manager'), ('agent');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 優先度ごとの目標(営業時間の分)
CREATE TABLE sla_policies (priority TEXT PRIMARY KEY CHECK (priority IN ('urgent', 'high', 'normal', 'low')), first_response_min INTEGER NOT NULL CHECK (first_response_min > 0), resolution_min INTEGER NOT NULL CHECK (resolution_min >= first_response_min));
INSERT INTO sla_policies VALUES ('urgent', 60, 240), ('high', 240, 480), ('normal', 480, 2400), ('low', 1440, 4800);
CREATE TABLE tickets (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, subject TEXT NOT NULL, priority TEXT NOT NULL REFERENCES sla_policies (priority),
  status TEXT NOT NULL CHECK (status IN ('open', 'pending_customer', 'resolved')), assignee INTEGER, created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL, first_response_at TEXT, resolved_at TEXT,
  -- 受付時点の目標を固定する(あとで方針を変えても、既存の問い合わせの期限は動かさない)
  first_response_min INTEGER NOT NULL, resolution_min INTEGER NOT NULL
);
-- お客様の返信待ちの間は SLA の時計を止める
CREATE TABLE ticket_pauses (ticket_id TEXT NOT NULL REFERENCES tickets (id), from_at TEXT NOT NULL, to_at TEXT, PRIMARY KEY (ticket_id, from_at));
CREATE UNIQUE INDEX ux_one_open_pause ON ticket_pauses (ticket_id) WHERE to_at IS NULL;
CREATE TABLE ticket_messages (id INTEGER PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets (id), kind TEXT NOT NULL CHECK (kind IN ('agent_reply', 'customer_reply', 'internal_note')), body TEXT NOT NULL, author INTEGER, created_at TEXT NOT NULL);
CREATE TRIGGER tickets_audit_update AFTER UPDATE ON tickets BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('tickets', NEW.id, 'update', json_object('status', OLD.status, 'assignee', OLD.assignee, 'priority', OLD.priority), json_object('status', NEW.status, 'assignee', NEW.assignee, 'priority', NEW.priority), (SELECT actor FROM app_context));
END;
