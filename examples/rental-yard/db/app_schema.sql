-- 建材レンタルの貸出・返却・料金(rental-yard)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 建材。week_rate は 6 課金日分、month_rate は 26 課金日分の料金。replacement = 紛失時の弁償額(1 個あたり)
CREATE TABLE items (code TEXT PRIMARY KEY, name TEXT NOT NULL, stock INTEGER NOT NULL CHECK (stock >= 0), daily_rate INTEGER NOT NULL, week_rate INTEGER, month_rate INTEGER, replacement INTEGER NOT NULL DEFAULT 0);
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
CREATE TABLE rentals (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers (id), out_on TEXT NOT NULL, planned_return_on TEXT NOT NULL, created_at TEXT NOT NULL, CHECK (planned_return_on >= out_on));
CREATE TABLE rental_lines (rental_id TEXT NOT NULL REFERENCES rentals (id), item_code TEXT NOT NULL REFERENCES items (code), qty INTEGER NOT NULL CHECK (qty > 0), PRIMARY KEY (rental_id, item_code));
-- 返却(一部返却あり)。lost = 紛失(弁償額を請求する。在庫に戻さない)
CREATE TABLE returns (id INTEGER PRIMARY KEY AUTOINCREMENT, rental_id TEXT NOT NULL REFERENCES rentals (id), item_code TEXT NOT NULL REFERENCES items (code), qty INTEGER NOT NULL CHECK (qty > 0), returned_on TEXT NOT NULL, lost INTEGER NOT NULL DEFAULT 0, rental_fee INTEGER NOT NULL, overdue_fee INTEGER NOT NULL, compensation INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TRIGGER items_audit_update AFTER UPDATE ON items BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('items', NEW.code, 'update', json_object('stock', OLD.stock), json_object('stock', NEW.stock), (SELECT actor FROM app_context));
END;
