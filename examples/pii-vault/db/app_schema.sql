-- pii-vault。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('dpo'), ('staff');
-- 顧客。氏名・メール・電話は暗号化して保存(メールは重複確認用の索引値だけ平文)。匿名化すると暗号文と索引値を消し、anonymized_at を入れる
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name_enc TEXT, email_enc TEXT, email_idx TEXT UNIQUE, phone_enc TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')), created_at TEXT NOT NULL, closed_at TEXT, anonymized_at TEXT, legal_hold INTEGER NOT NULL DEFAULT 0);
-- 取引。restricted = 削除請求を受けたが法定の保存義務で残している(処理を制限)
CREATE TABLE transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers (id), amount INTEGER NOT NULL, created_at TEXT NOT NULL, restricted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers (id), body_enc TEXT, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')), created_at TEXT NOT NULL, closed_at TEXT, anonymized_at TEXT);
-- 本人からの開示・削除の請求。deadline = 受付から 30 日
CREATE TABLE requests (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers (id), type TEXT NOT NULL CHECK (type IN ('access', 'erasure')), received_on TEXT NOT NULL, deadline TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'completed', 'rejected')), result_json TEXT, handled_by INTEGER);
-- 元の個人情報を見た記録(追記専用)。目的の記入が必須
CREATE TABLE access_log (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, user_id INTEGER NOT NULL, purpose TEXT NOT NULL CHECK (length(purpose) >= 3), fields TEXT NOT NULL, at TEXT NOT NULL);
CREATE TRIGGER access_log_no_update BEFORE UPDATE ON access_log BEGIN SELECT RAISE(ABORT, 'access_log is append-only'); END;
CREATE TRIGGER access_log_no_delete BEFORE DELETE ON access_log BEGIN SELECT RAISE(ABORT, 'access_log is append-only'); END;
CREATE TRIGGER customers_audit_update AFTER UPDATE ON customers BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('customers', NEW.id, 'update', json_object('status', OLD.status, 'anonymized', OLD.anonymized_at IS NOT NULL, 'legal_hold', OLD.legal_hold), json_object('status', NEW.status, 'anonymized', NEW.anonymized_at IS NOT NULL, 'legal_hold', NEW.legal_hold), (SELECT actor FROM app_context));
END;
CREATE TRIGGER transactions_audit_delete AFTER DELETE ON transactions BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, actor) VALUES ('transactions', OLD.id, 'delete', json_object('customer_id', OLD.customer_id, 'created_at', OLD.created_at), (SELECT actor FROM app_context));
END;
