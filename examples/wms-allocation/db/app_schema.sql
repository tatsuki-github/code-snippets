-- 倉庫管理の在庫引当・出荷(wms-allocation)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 商品。shelf_life_days があれば賞味期限の管理対象(納品期限 1/3 ルール)
CREATE TABLE items (sku TEXT PRIMARY KEY, name TEXT NOT NULL, shelf_life_days INTEGER CHECK (shelf_life_days IS NULL OR shelf_life_days > 0));
CREATE TABLE lots (
  id TEXT PRIMARY KEY, sku TEXT NOT NULL REFERENCES items (sku), lot_no TEXT NOT NULL, location TEXT NOT NULL, received_on TEXT NOT NULL, expires_on TEXT,
  on_hand INTEGER NOT NULL CHECK (on_hand >= 0), allocated INTEGER NOT NULL DEFAULT 0 CHECK (allocated >= 0 AND allocated <= on_hand),
  UNIQUE (sku, lot_no, location)
);
-- 出荷先。three_rule = 1 なら納品期限 1/3 ルールを守る(小売の物流センター)
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, three_rule INTEGER NOT NULL DEFAULT 0);
-- 出荷先ごと・商品ごとに、最後に出荷した賞味期限(これより古いロットは出さない)
CREATE TABLE customer_last_expiry (customer_id INTEGER NOT NULL REFERENCES customers (id), sku TEXT NOT NULL, expires_on TEXT NOT NULL, PRIMARY KEY (customer_id, sku));
CREATE TABLE orders (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers (id), ship_on TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('received', 'allocated', 'shipped', 'cancelled')), created_at TEXT NOT NULL
);
CREATE TABLE order_lines (order_id TEXT NOT NULL REFERENCES orders (id), line_no INTEGER NOT NULL, sku TEXT NOT NULL REFERENCES items (sku), qty INTEGER NOT NULL CHECK (qty > 0), PRIMARY KEY (order_id, line_no));
CREATE TABLE allocations (order_id TEXT NOT NULL REFERENCES orders (id), line_no INTEGER NOT NULL, lot_id TEXT NOT NULL REFERENCES lots (id), qty INTEGER NOT NULL CHECK (qty > 0));
CREATE TRIGGER lots_audit_update AFTER UPDATE ON lots BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('lots', NEW.id, 'update', json_object('on_hand', OLD.on_hand, 'allocated', OLD.allocated, 'location', OLD.location), json_object('on_hand', NEW.on_hand, 'allocated', NEW.allocated, 'location', NEW.location), (SELECT actor FROM app_context));
END;
