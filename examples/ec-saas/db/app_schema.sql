-- EC SaaS(ec-saas)の業務テーブル。rbac_schema.sql、audit_log.sql を先に適用する。
-- shop_id を持つテーブルは店舗(テナント)ごとに分離する。金額は円の整数で、商品価格は税込。日時は UTC の ISO 文字列。
INSERT INTO roles (name) VALUES ('admin'), ('member');  -- admin=運営、member=店舗のスタッフ
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);
CREATE TABLE idempotency_keys (scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (scope, key));
CREATE TABLE webhook_events (source TEXT NOT NULL, event_id TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), PRIMARY KEY (source, event_id));

CREATE TABLE shops (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE CHECK (code GLOB '[A-Z]*' AND code NOT GLOB '*[^A-Z0-9]*' AND length(code) BETWEEN 2 AND 8),  -- 注文番号の接頭辞
  name           TEXT NOT NULL,
  public_key     TEXT NOT NULL UNIQUE,            -- ストアフロントが使う公開キー(秘密ではない。権限は商品の閲覧と注文のみ)
  allowed_origins TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allowed_origins)),  -- ストアフロントの CORS 許可
  stripe_webhook_secret TEXT,
  shipping_flat  INTEGER NOT NULL DEFAULT 0, shipping_remote_extra INTEGER NOT NULL DEFAULT 0, free_shipping_over INTEGER,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended'))
);
CREATE TABLE memberships (user_id INTEGER PRIMARY KEY REFERENCES users (id), shop_id TEXT NOT NULL REFERENCES shops (id));

CREATE TABLE products (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops (id), title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE variants (
  id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops (id), product_id TEXT NOT NULL REFERENCES products (id),
  sku TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL CHECK (price > 0), tax_rate INTEGER NOT NULL CHECK (tax_rate IN (8, 10)),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0), active INTEGER NOT NULL DEFAULT 1, UNIQUE (shop_id, sku)
);
CREATE TABLE coupons (
  id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops (id), code TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
  value INTEGER NOT NULL CHECK (value > 0), min_subtotal INTEGER NOT NULL DEFAULT 0, max_uses INTEGER, used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT, active INTEGER NOT NULL DEFAULT 1, UNIQUE (shop_id, code),
  CHECK (kind <> 'percent' OR value <= 100), CHECK (max_uses IS NULL OR used <= max_uses)
);
CREATE TABLE coupon_redemptions (coupon_id TEXT NOT NULL REFERENCES coupons (id), email_key TEXT NOT NULL, order_id TEXT NOT NULL, PRIMARY KEY (coupon_id, email_key));  -- 1 人 1 回

CREATE TABLE orders (
  id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops (id), number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending_payment', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded')),
  email TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, postal_code TEXT NOT NULL, prefecture TEXT NOT NULL, address TEXT NOT NULL,
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL, tax_total INTEGER NOT NULL, by_rate TEXT NOT NULL CHECK (json_valid(by_rate)),
  coupon_code TEXT, session_id TEXT, checkout_url TEXT, payment_intent TEXT, tracking_no TEXT,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL, paid_at TEXT, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX ix_orders_shop ON orders (shop_id, status, created_at);
CREATE UNIQUE INDEX ux_orders_session ON orders (session_id) WHERE session_id IS NOT NULL;
CREATE TABLE order_lines (order_id TEXT NOT NULL REFERENCES orders (id), sku TEXT NOT NULL, title TEXT NOT NULL, unit_price INTEGER NOT NULL, tax_rate INTEGER NOT NULL, qty INTEGER NOT NULL, amount INTEGER NOT NULL, discounted INTEGER NOT NULL, PRIMARY KEY (order_id, sku));
CREATE TABLE payment_issues (id INTEGER PRIMARY KEY, shop_id TEXT NOT NULL, order_id TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);  -- 金額不一致・期限後の入金など人が確認するもの

-- 店舗の外部システムへ送る Webhook。イベントは注文の変更と同じトランザクションで deliveries に積む(送信に失敗しても、積んだ事実は消えない)
CREATE TABLE webhook_endpoints (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops (id), url TEXT NOT NULL, secret TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE webhook_deliveries (
  id TEXT PRIMARY KEY, endpoint_id TEXT NOT NULL REFERENCES webhook_endpoints (id), shop_id TEXT NOT NULL, event_id TEXT NOT NULL, event_type TEXT NOT NULL, payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')), attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL,
  last_status INTEGER, last_error TEXT, created_at TEXT NOT NULL, delivered_at TEXT, UNIQUE (endpoint_id, event_id)
);
CREATE INDEX ix_deliveries_due ON webhook_deliveries (status, next_attempt_at);

CREATE TRIGGER orders_audit_insert AFTER INSERT ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('orders', NEW.id, 'insert', json_object('number', NEW.number, 'status', NEW.status, 'total', NEW.total), (SELECT actor FROM app_context));
END;
CREATE TRIGGER orders_audit_update AFTER UPDATE ON orders BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('orders', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'tracking_no', NEW.tracking_no), (SELECT actor FROM app_context));
END;
