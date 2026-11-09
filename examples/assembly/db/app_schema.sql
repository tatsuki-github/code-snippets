-- 組合の総会(assembly)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- notice_days = 招集通知を会日の何日前までに出すか(規約で定める。区分所有法は 1 週間前、標準管理規約は 2 週間前)
INSERT INTO settings (key, value) VALUES ('notice_days', '14');
CREATE TABLE members (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, unit TEXT NOT NULL UNIQUE, votes INTEGER NOT NULL CHECK (votes >= 1), active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE assemblies (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, held_on TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('draft', 'notified', 'closed')), notified_on TEXT, closed_on TEXT
);
CREATE TABLE agenda (id INTEGER PRIMARY KEY AUTOINCREMENT, assembly_id TEXT NOT NULL REFERENCES assemblies (id), no INTEGER NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('ordinary', 'special', 'rebuild')), result TEXT, UNIQUE (assembly_id, no));
-- 招集通知の時点の組合員と議決権(その後に名簿が変わっても、この総会の票は変わらない)
CREATE TABLE assembly_members (assembly_id TEXT NOT NULL REFERENCES assemblies (id), member_id INTEGER NOT NULL REFERENCES members (id), votes INTEGER NOT NULL, PRIMARY KEY (assembly_id, member_id));
CREATE TABLE ballots (assembly_id TEXT NOT NULL REFERENCES assemblies (id), member_id INTEGER NOT NULL REFERENCES members (id), how TEXT NOT NULL CHECK (how IN ('attend', 'proxy', 'written')), submitted_at TEXT NOT NULL, PRIMARY KEY (assembly_id, member_id));
CREATE TABLE ballot_votes (assembly_id TEXT NOT NULL, member_id INTEGER NOT NULL, agenda_id INTEGER NOT NULL REFERENCES agenda (id), vote TEXT NOT NULL CHECK (vote IN ('for', 'against', 'abstain')), PRIMARY KEY (assembly_id, member_id, agenda_id));
CREATE TRIGGER assemblies_audit_update AFTER UPDATE ON assemblies BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('assemblies', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
