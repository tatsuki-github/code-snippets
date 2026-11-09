-- 面接の日程調整(interview-scheduler)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE interviewers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
-- 面接官の既存の予定(他の会議など)。start_at/end_at は UTC の ISO 8601
CREATE TABLE busy (id INTEGER PRIMARY KEY AUTOINCREMENT, interviewer_id INTEGER NOT NULL REFERENCES interviewers (id), start_at TEXT NOT NULL, end_at TEXT NOT NULL, note TEXT, CHECK (end_at > start_at));
CREATE TABLE candidates (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
-- 候補者が回答した都合のよい時間帯
CREATE TABLE candidate_free (candidate_id INTEGER NOT NULL REFERENCES candidates (id), start_at TEXT NOT NULL, end_at TEXT NOT NULL, CHECK (end_at > start_at));
-- 面接。proposed = 仮押さえ(hold_until まで他の調整を止める)、confirmed = 確定
CREATE TABLE interviews (
  id TEXT PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES candidates (id), start_at TEXT NOT NULL, end_at TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('proposed', 'confirmed', 'cancelled')),
  hold_until TEXT, created_at TEXT NOT NULL
);
CREATE TABLE interview_panel (interview_id TEXT NOT NULL REFERENCES interviews (id), interviewer_id INTEGER NOT NULL REFERENCES interviewers (id), PRIMARY KEY (interview_id, interviewer_id));
CREATE TRIGGER interviews_audit_update AFTER UPDATE ON interviews BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('interviews', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
