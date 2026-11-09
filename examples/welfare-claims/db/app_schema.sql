-- welfare-claims。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('staff');
-- 事業所の設定(1 行): 地域区分ごとの単価(円/単位)
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), unit_price REAL NOT NULL);
INSERT INTO settings (id, unit_price) VALUES (1, 10.0);
-- サービスコード(1 回の提供の単位数)
CREATE TABLE service_codes (code TEXT PRIMARY KEY, name TEXT NOT NULL, units INTEGER NOT NULL CHECK (units > 0));
-- 利用者。受給者証番号(10 桁)は暗号化して保存し、重複確認用の索引値だけを平文で持つ。category = 世帯の所得区分、granted_days = 月の支給量(日数)
CREATE TABLE clients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, recipient_enc TEXT NOT NULL, recipient_idx TEXT NOT NULL UNIQUE, category TEXT NOT NULL CHECK (category IN ('welfare', 'lowIncome', 'general1', 'general2')), granted_days INTEGER NOT NULL CHECK (granted_days BETWEEN 1 AND 31), created_at TEXT NOT NULL);
-- 提供実績(1 人 1 日 1 件。同じ日は上書き)
CREATE TABLE records (client_id INTEGER NOT NULL REFERENCES clients (id), date TEXT NOT NULL, code TEXT NOT NULL REFERENCES service_codes (code), units INTEGER NOT NULL, PRIMARY KEY (client_id, date));
-- 他の事業所の利用者負担(この事業所が上限額管理事業所のとき、月ごとに報告を受けた額)
CREATE TABLE other_copays (client_id INTEGER NOT NULL REFERENCES clients (id), ym TEXT NOT NULL, office TEXT NOT NULL, copay INTEGER NOT NULL CHECK (copay >= 0), PRIMARY KEY (client_id, ym, office));
-- 締めた月の請求(以後、その月の実績は変更できない)
CREATE TABLE claims (ym TEXT PRIMARY KEY, unit_price REAL NOT NULL, closed_at TEXT NOT NULL, snapshot TEXT NOT NULL);
CREATE TRIGGER records_audit_update AFTER UPDATE ON records BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('records', NEW.client_id || ':' || NEW.date, 'update', json_object('code', OLD.code), json_object('code', NEW.code), (SELECT actor FROM app_context));
END;
