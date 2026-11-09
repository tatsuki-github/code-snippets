-- restaurant-orders。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('manager'), ('waiter');
CREATE TABLE tables (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL UNIQUE, seats INTEGER NOT NULL CHECK (seats > 0));
-- メニュー。price_excl = 税抜価格(円)。alcohol = 酒類(テイクアウトでも軽減税率の対象外)
CREATE TABLE menu_items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, price_excl INTEGER NOT NULL CHECK (price_excl >= 0), station TEXT NOT NULL CHECK (station IN ('kitchen', 'drink')), alcohol INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
-- 来店(1 組の会計単位)。service = 店内 / テイクアウト(税率が変わる)
CREATE TABLE visits (id INTEGER PRIMARY KEY AUTOINCREMENT, table_id INTEGER NOT NULL REFERENCES tables (id), guests INTEGER NOT NULL CHECK (guests > 0), service TEXT NOT NULL CHECK (service IN ('dine_in', 'takeout')), status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'void')), opened_at TEXT NOT NULL, closed_at TEXT);
CREATE UNIQUE INDEX visits_one_open_per_table ON visits (table_id) WHERE status = 'open';
-- 注文の明細。名前・単価・酒類・持ち場は注文時点の控え(あとでメニューを変えても過去の会計は変わらない)
CREATE TABLE order_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, visit_id INTEGER NOT NULL REFERENCES visits (id), menu_item_id INTEGER NOT NULL REFERENCES menu_items (id), name TEXT NOT NULL, unit_price_excl INTEGER NOT NULL, alcohol INTEGER NOT NULL, station TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), note TEXT, status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('ordered', 'cooking', 'served', 'cancelled')), ordered_at TEXT NOT NULL);
CREATE TABLE payments (id INTEGER PRIMARY KEY AUTOINCREMENT, visit_id INTEGER NOT NULL UNIQUE REFERENCES visits (id), method TEXT NOT NULL CHECK (method IN ('cash', 'card')), amount INTEGER NOT NULL, tax_json TEXT NOT NULL, paid_at TEXT NOT NULL);
CREATE TRIGGER order_lines_audit_update AFTER UPDATE ON order_lines BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('order_lines', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
