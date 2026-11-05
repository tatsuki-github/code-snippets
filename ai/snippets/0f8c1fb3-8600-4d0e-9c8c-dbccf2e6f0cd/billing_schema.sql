-- 請求・サブスクリプションのスキーマ（金額は最小通貨単位の整数。SQLite 3.35+ で動作確認）
PRAGMA foreign_keys = ON;

CREATE TABLE customers (
  id                 INTEGER PRIMARY KEY,
  email              TEXT NOT NULL UNIQUE,
  name               TEXT NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),  -- 楽観ロック用（crudResource の Repository が要求する）
  invoice_reg_number TEXT CHECK (invoice_reg_number IS NULL OR invoice_reg_number GLOB 'T[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]')
);
CREATE TABLE plans (
  id           INTEGER PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('month', 'year')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency     TEXT NOT NULL DEFAULT 'JPY' CHECK (length(currency) = 3)
);
CREATE TABLE subscriptions (
  id                   INTEGER PRIMARY KEY,
  customer_id          INTEGER NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  plan_id              INTEGER NOT NULL REFERENCES plans (id),
  status               TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'canceled')),
  current_period_start TEXT NOT NULL,
  current_period_end   TEXT NOT NULL,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  CHECK (current_period_end > current_period_start)
);
-- 顧客あたり有効なサブスクリプションは 1 つだけ
CREATE UNIQUE INDEX ux_subscriptions_one_active ON subscriptions (customer_id) WHERE status IN ('trialing', 'active', 'past_due');

CREATE TABLE invoices (
  id           INTEGER PRIMARY KEY,
  number       TEXT NOT NULL UNIQUE,  -- 連番。欠番を作らない運用はアプリ側で担保する
  customer_id  INTEGER NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'void')),
  issued_at    TEXT,
  CHECK (status = 'draft' OR issued_at IS NOT NULL)
);
CREATE TABLE invoice_lines (
  id          INTEGER PRIMARY KEY,
  invoice_id  INTEGER NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_minor  INTEGER NOT NULL,           -- 値引き行は負数
  tax_rate    INTEGER NOT NULL CHECK (tax_rate IN (0, 8, 10))
);
CREATE INDEX idx_invoice_lines_invoice ON invoice_lines (invoice_id);

-- 決済イベント（Webhook）の冪等処理: 同じ event_id は 2 回挿入できない
CREATE TABLE payment_events (
  id          INTEGER PRIMARY KEY,
  provider    TEXT NOT NULL,
  event_id    TEXT NOT NULL,
  invoice_id  INTEGER REFERENCES invoices (id),
  amount_minor INTEGER NOT NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (provider, event_id)
);

-- 税率ごとの請求集計（端数処理は税率ごとに 1 回: 切り捨ての例）
CREATE VIEW invoice_totals AS
SELECT invoice_id, tax_rate,
       SUM(quantity * unit_minor) AS subtotal_minor,
       CAST(SUM(quantity * unit_minor) * tax_rate / 100 AS INTEGER) AS tax_minor
FROM invoice_lines
GROUP BY invoice_id, tax_rate;

-- PostgreSQL への移植: 金額は BIGINT、日時は TIMESTAMPTZ、GLOB → ~ '^T[0-9]{13}$'、負数の切り捨ては FLOOR/TRUNC の仕様に注意。
