-- 需要家向けの補充発注(supply-order)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- lead_days = 発注から入荷までの営業日数、cutoff_hour = その時刻(日本時間)を過ぎた発注は翌営業日の扱い
CREATE TABLE suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, lead_days INTEGER NOT NULL CHECK (lead_days >= 1), cutoff_hour INTEGER NOT NULL DEFAULT 14 CHECK (cutoff_hour BETWEEN 0 AND 23));
CREATE TABLE items (
  sku TEXT PRIMARY KEY, name TEXT NOT NULL, supplier_id INTEGER NOT NULL REFERENCES suppliers (id), lot INTEGER NOT NULL DEFAULT 1 CHECK (lot >= 1), moq INTEGER NOT NULL DEFAULT 0,
  max_stock INTEGER, service_level REAL NOT NULL DEFAULT 0.95 CHECK (service_level > 0 AND service_level < 1), review_days INTEGER NOT NULL DEFAULT 1, on_hand INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0)
);
CREATE TABLE daily_sales (sku TEXT NOT NULL REFERENCES items (sku), date TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty >= 0), PRIMARY KEY (sku, date));
CREATE TABLE purchase_orders (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, supplier_id INTEGER NOT NULL REFERENCES suppliers (id), status TEXT NOT NULL CHECK (status IN ('draft', 'ordered', 'partial', 'received', 'cancelled')), ordered_at TEXT, eta TEXT, created_at TEXT NOT NULL);
CREATE TABLE po_lines (po_id TEXT NOT NULL REFERENCES purchase_orders (id), sku TEXT NOT NULL REFERENCES items (sku), qty INTEGER NOT NULL CHECK (qty > 0), received INTEGER NOT NULL DEFAULT 0 CHECK (received >= 0), PRIMARY KEY (po_id, sku));
CREATE TABLE receipts (receipt_no TEXT PRIMARY KEY, po_id TEXT NOT NULL REFERENCES purchase_orders (id), received_at TEXT NOT NULL);
CREATE TRIGGER items_audit_update AFTER UPDATE ON items BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('items', NEW.sku, 'update', json_object('on_hand', OLD.on_hand), json_object('on_hand', NEW.on_hand), (SELECT actor FROM app_context));
END;
