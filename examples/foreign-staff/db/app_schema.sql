-- 外国人材の在留管理(foreign-staff)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
-- 在留カード番号は項目単位で暗号化(card_enc)し、重複の確認は索引値(card_idx、HMAC)で行う。status = 在留資格
CREATE TABLE workers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('tokutei1', 'other')), period_start TEXT NOT NULL, valid_until TEXT NOT NULL,
  card_enc TEXT NOT NULL, card_idx TEXT NOT NULL UNIQUE, applied_on TEXT, decided_on TEXT, created_at TEXT NOT NULL, CHECK (valid_until >= period_start)
);
-- 過去の在留期間(特定技能 1 号の通算の上限の計算に使う)。更新が許可されると、終わった期間がここに入る
CREATE TABLE past_periods (worker_id INTEGER NOT NULL REFERENCES workers (id), from_on TEXT NOT NULL, to_on TEXT NOT NULL, PRIMARY KEY (worker_id, from_on), CHECK (to_on >= from_on));
CREATE TABLE shifts (worker_id INTEGER NOT NULL REFERENCES workers (id), date TEXT NOT NULL, PRIMARY KEY (worker_id, date));
CREATE TRIGGER workers_audit_update AFTER UPDATE ON workers BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('workers', NEW.id, 'update', json_object('valid_until', OLD.valid_until, 'applied_on', OLD.applied_on), json_object('valid_until', NEW.valid_until, 'applied_on', NEW.applied_on), (SELECT actor FROM app_context));
END;
