-- dental-recall。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('staff');
-- 医院の設定(1 行): 休診の曜日(0=日曜〜6=土曜、カンマ区切り)。祝日は別に休診として扱う
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), closed_weekdays TEXT NOT NULL, closed_on_holidays INTEGER NOT NULL DEFAULT 1);
INSERT INTO settings (id, closed_weekdays) VALUES (1, '0,4');
-- 患者。phone = 正規化した数字。interval_months = リコールの間隔(歯周病の管理は 3、通常は 6)。opt_out = 連絡を望まない
CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, interval_months INTEGER NOT NULL DEFAULT 6 CHECK (interval_months BETWEEN 1 AND 24), opt_out INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE (name, phone));
CREATE TABLE visits (id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER NOT NULL REFERENCES patients (id), date TEXT NOT NULL, kind TEXT NOT NULL, UNIQUE (patient_id, date));
-- リコールの案内の記録
CREATE TABLE contacts (id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER NOT NULL REFERENCES patients (id), sent_on TEXT NOT NULL, channel TEXT NOT NULL CHECK (channel IN ('line', 'sms', 'phone', 'mail')), created_by INTEGER NOT NULL);
CREATE TRIGGER patients_audit_update AFTER UPDATE ON patients BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('patients', NEW.id, 'update', json_object('opt_out', OLD.opt_out, 'interval_months', OLD.interval_months), json_object('opt_out', NEW.opt_out, 'interval_months', NEW.interval_months), (SELECT actor FROM app_context));
END;
