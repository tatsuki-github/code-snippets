-- B2B マーケットプレイス(b2b-market)の業務テーブル。rbac_schema.sql、audit_log.sql を先に適用する。
-- 金額はすべて円の整数。日時は UTC の ISO 文字列。月の判定(締め)は JST で行う。
INSERT INTO roles (name) VALUES ('admin'), ('member');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
-- 注文の二重送信対策(Idempotency-Key)。再起動をまたいで効くよう DB に保存する
CREATE TABLE idempotency_keys (scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (scope, key));

CREATE TABLE organizations (
  id               TEXT PRIMARY KEY,
  kind             TEXT NOT NULL CHECK (kind IN ('brand', 'retailer', 'operator')),
  name             TEXT NOT NULL,
  name_key         TEXT NOT NULL,   -- 名寄せキー(法人格・全角半角の違いを吸収)
  payer_key        TEXT,            -- 小売店の振込人名義(正規化済み)。入金消込に使う
  invoice_reg_no   TEXT CHECK (invoice_reg_no IS NULL OR invoice_reg_no GLOB 'T[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  credit_limit     INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),         -- 与信枠(小売店)
  pay_months_after INTEGER NOT NULL DEFAULT 1 CHECK (pay_months_after BETWEEN 0 AND 3),  -- 締め月の何か月後に支払うか
  pay_day          INTEGER NOT NULL DEFAULT 0 CHECK (pay_day BETWEEN 0 AND 28),  -- 0=月末
  commission_bp    INTEGER NOT NULL DEFAULT 0 CHECK (commission_bp BETWEEN 0 AND 5000),  -- 手数料(ブランド)。1bp=0.01%
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX ix_org_payer ON organizations (payer_key) WHERE payer_key IS NOT NULL;
CREATE TABLE memberships (user_id INTEGER PRIMARY KEY REFERENCES users (id), org_id TEXT NOT NULL REFERENCES organizations (id));

CREATE TABLE products (
  id        TEXT PRIMARY KEY,
  brand_id  TEXT NOT NULL REFERENCES organizations (id),
  sku       TEXT NOT NULL,
  name      TEXT NOT NULL,
  price     INTEGER NOT NULL CHECK (price > 0),                 -- 卸値(税抜)
  tax_rate  INTEGER NOT NULL CHECK (tax_rate IN (8, 10)),
  min_lot   INTEGER NOT NULL DEFAULT 1 CHECK (min_lot >= 1),
  stock     INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),      -- 在庫は 0 を下回れない(DB でも保証)
  active    INTEGER NOT NULL DEFAULT 1,
  UNIQUE (brand_id, sku)
);

CREATE TABLE invoices (
  id          TEXT PRIMARY KEY,
  number      TEXT NOT NULL UNIQUE,
  retailer_id TEXT NOT NULL REFERENCES organizations (id),
  month       TEXT NOT NULL,           -- 締め月 YYYY-MM
  issued_on   TEXT NOT NULL,
  due_on      TEXT NOT NULL,
  subtotal    INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL,
  paid        INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  status      TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'paid')),
  by_rate     TEXT NOT NULL CHECK (json_valid(by_rate)),
  registration_no TEXT,                -- 発行者の登録番号(適格請求書)
  UNIQUE (retailer_id, month),
  CHECK (paid <= total)
);

CREATE TABLE orders (
  id          TEXT PRIMARY KEY,
  number      TEXT NOT NULL UNIQUE,
  retailer_id TEXT NOT NULL REFERENCES organizations (id),
  brand_id    TEXT NOT NULL REFERENCES organizations (id),
  status      TEXT NOT NULL CHECK (status IN ('placed', 'accepted', 'shipped', 'delivered', 'rejected', 'cancelled')),
  subtotal    INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL,
  tracking_no TEXT,
  created_by  INTEGER NOT NULL REFERENCES users (id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  delivered_at TEXT,
  invoice_id  TEXT REFERENCES invoices (id),
  payout_id   TEXT,
  version     INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX ix_orders_retailer ON orders (retailer_id, status);
CREATE INDEX ix_orders_brand ON orders (brand_id, status);
CREATE TABLE order_lines (
  order_id   TEXT NOT NULL REFERENCES orders (id),
  product_id TEXT NOT NULL REFERENCES products (id),
  sku TEXT NOT NULL, name TEXT NOT NULL,
  unit_price INTEGER NOT NULL, tax_rate INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), amount INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE payments (
  id          INTEGER PRIMARY KEY,
  invoice_id  TEXT NOT NULL REFERENCES invoices (id),
  amount      INTEGER NOT NULL CHECK (amount > 0),
  received_on TEXT NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('bank_csv', 'manual')),
  bank_ref    TEXT UNIQUE            -- 同じ明細行の二重取り込みを防ぐ
);
CREATE TABLE payouts (
  id TEXT PRIMARY KEY, brand_id TEXT NOT NULL REFERENCES organizations (id), month TEXT NOT NULL, pay_on TEXT NOT NULL,
  gross INTEGER NOT NULL, fee INTEGER NOT NULL, fee_tax INTEGER NOT NULL, net INTEGER NOT NULL,
  UNIQUE (brand_id, month)
);

CREATE TRIGGER orders_audit_insert AFTER INSERT ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor)
  VALUES ('orders', NEW.id, 'insert', json_object('number', NEW.number, 'status', NEW.status, 'total', NEW.total), (SELECT actor FROM app_context));
END;
CREATE TRIGGER orders_audit_update AFTER UPDATE ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('orders', NEW.id, 'update', json_object('status', OLD.status, 'invoice_id', OLD.invoice_id), json_object('status', NEW.status, 'invoice_id', NEW.invoice_id, 'tracking_no', NEW.tracking_no), (SELECT actor FROM app_context));
END;
