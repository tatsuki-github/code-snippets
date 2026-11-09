-- subscription-box。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('support');
CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, price_excl INTEGER NOT NULL CHECK (price_excl >= 0), active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
-- 定期便の契約。anchor = 最初の名目の日(以降は基準日から数える)。every × unit = 周期
CREATE TABLE subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers (id), anchor TEXT NOT NULL, every INTEGER NOT NULL, unit TEXT NOT NULL CHECK (unit IN ('week', 'month')), status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')), created_at TEXT NOT NULL);
CREATE TABLE subscription_items (subscription_id INTEGER NOT NULL REFERENCES subscriptions (id), product_id INTEGER NOT NULL REFERENCES products (id), qty INTEGER NOT NULL CHECK (qty > 0), PRIMARY KEY (subscription_id, product_id));
CREATE TABLE skips (subscription_id INTEGER NOT NULL REFERENCES subscriptions (id), nominal TEXT NOT NULL, PRIMARY KEY (subscription_id, nominal));
CREATE TABLE pauses (id INTEGER PRIMARY KEY AUTOINCREMENT, subscription_id INTEGER NOT NULL REFERENCES subscriptions (id), from_on TEXT NOT NULL, to_on TEXT NOT NULL, CHECK (to_on >= from_on));
-- 注文は変更の締切の翌日のバッチで確定する。同じ契約・同じ名目の日は 1 件(バッチを何度流しても重複しない)
CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, subscription_id INTEGER NOT NULL REFERENCES subscriptions (id), nominal TEXT NOT NULL, ship_date TEXT NOT NULL, order_no INTEGER NOT NULL, discount_pct INTEGER NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'shipped', 'cancelled')), created_at TEXT NOT NULL, UNIQUE (subscription_id, nominal));
CREATE TABLE order_lines (order_id INTEGER NOT NULL REFERENCES orders (id), product_id INTEGER NOT NULL REFERENCES products (id), name TEXT NOT NULL, unit_price_excl INTEGER NOT NULL, qty INTEGER NOT NULL, PRIMARY KEY (order_id, product_id));
CREATE TRIGGER orders_audit_update AFTER UPDATE ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('orders', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
