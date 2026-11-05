-- 整体院予約システム（salon-booking）の業務テーブル。ユーザー/ロールは rbac_schema.sql、監査ログ本体は audit_log.sql を先に適用する。
-- 日時は UTC の ISO 文字列で保存し、表示・営業時間の判定だけ JST（+09:00）で行う。金額は税込の円（整数）。

INSERT INTO roles (name) VALUES ('owner'), ('manager'), ('staff');

CREATE TABLE user_totp (  -- 二要素認証（TOTP）。enabled=1 になったユーザーはログイン時にコード必須
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  secret  TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  last_counter INTEGER NOT NULL DEFAULT 0  -- 使用済みコードの再利用（リプレイ）防止
);

CREATE TABLE shops (
  id               INTEGER PRIMARY KEY,
  name             TEXT NOT NULL,
  open_time        TEXT NOT NULL CHECK (open_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  close_time       TEXT NOT NULL CHECK (close_time GLOB '[0-2][0-9]:[0-5][0-9]' AND close_time > open_time),
  slot_minutes     INTEGER NOT NULL DEFAULT 30 CHECK (slot_minutes IN (10, 15, 20, 30, 60)),
  capacity         INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 20),  -- 同時に施術できる数（ベッド/施術者）
  closed_weekdays  TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(closed_weekdays)),  -- 0=日 ... 6=土
  open_on_holidays INTEGER NOT NULL DEFAULT 1 CHECK (open_on_holidays IN (0, 1)),
  min_lead_minutes INTEGER NOT NULL DEFAULT 60 CHECK (min_lead_minutes >= 0),
  version          INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE shop_closures (shop_id INTEGER NOT NULL REFERENCES shops (id), date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), PRIMARY KEY (shop_id, date));

CREATE TABLE menus (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 10 AND 240),
  buffer_min   INTEGER NOT NULL DEFAULT 0 CHECK (buffer_min BETWEEN 0 AND 60),  -- 施術後の片付け時間（枠を占有する）
  price_yen    INTEGER NOT NULL CHECK (price_yen >= 0),  -- 税込（総額表示）
  tax_rate     INTEGER NOT NULL DEFAULT 10 CHECK (tax_rate IN (8, 10)),
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  version      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE customers (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  kana       TEXT NOT NULL DEFAULT '',   -- 検索用に全角カタカナへ正規化して保存
  phone      TEXT NOT NULL,              -- 数字のみ（正規化済み）
  email      TEXT,
  line_user_id TEXT,
  note       TEXT NOT NULL DEFAULT '',
  version    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX ux_customers_phone ON customers (phone);
CREATE UNIQUE INDEX ux_customers_line ON customers (line_user_id) WHERE line_user_id IS NOT NULL;

CREATE TABLE bookings (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                  -- 顧客に見せる予約番号（推測困難なランダム）
  shop_id     INTEGER NOT NULL REFERENCES shops (id),
  menu_id     INTEGER NOT NULL REFERENCES menus (id),
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  starts_at   TEXT NOT NULL,                         -- UTC ISO（ミリ秒まで固定長）
  ends_at     TEXT NOT NULL,
  blocked_until TEXT NOT NULL,                       -- ends_at + バッファ。空き判定はこの時刻まで占有
  status      TEXT NOT NULL CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'completed', 'no_show')),
  price_yen   INTEGER NOT NULL,                      -- 予約時点の価格を固定（メニュー改定の影響を受けない）
  tax_rate    INTEGER NOT NULL,
  hold_expires_at TEXT,                              -- pending_payment の仮押さえ期限
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent TEXT,
  refund_status TEXT NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'requested', 'refunded', 'failed')),
  cancelled_reason TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (ends_at > starts_at AND blocked_until >= ends_at)
);
CREATE INDEX idx_bookings_shop_time ON bookings (shop_id, starts_at);
CREATE INDEX idx_bookings_customer ON bookings (customer_id);
-- 同じ顧客が同じ店・同じ時刻に有効な予約を二重に持てない（二重送信・再試行の最終防衛線）
CREATE UNIQUE INDEX ux_bookings_active_slot ON bookings (customer_id, shop_id, starts_at) WHERE status IN ('pending_payment', 'confirmed');

CREATE TABLE webhook_events (  -- Stripe / LINE の Webhook を 1 回だけ処理するための受信記録（再送・順不同に耐える）
  source      TEXT NOT NULL,
  event_id    TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (source, event_id)
);

CREATE TABLE notifications (  -- 通知の送信キュー（DB 永続: 再起動しても残る）
  id         INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings (id),
  kind       TEXT NOT NULL CHECK (kind IN ('confirmation', 'reminder', 'cancellation')),
  send_at    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts   INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT,
  last_error TEXT,
  channel    TEXT,
  UNIQUE (booking_id, kind)
);
CREATE INDEX idx_notifications_due ON notifications (status, send_at);

-- 変更履歴（audit_log.sql のトリガー: 操作者は app_context から取得）
CREATE TRIGGER bookings_audit_insert AFTER INSERT ON bookings BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor)
  VALUES ('bookings', NEW.id, 'insert', json_object('status', NEW.status, 'starts_at', NEW.starts_at, 'price_yen', NEW.price_yen), (SELECT actor FROM app_context));
END;
CREATE TRIGGER bookings_audit_update AFTER UPDATE ON bookings BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('bookings', NEW.id, 'update',
          json_object('status', OLD.status, 'starts_at', OLD.starts_at, 'price_yen', OLD.price_yen, 'refund_status', OLD.refund_status),
          json_object('status', NEW.status, 'starts_at', NEW.starts_at, 'price_yen', NEW.price_yen, 'refund_status', NEW.refund_status), (SELECT actor FROM app_context));
END;
CREATE TRIGGER customers_audit_update AFTER UPDATE ON customers BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('customers', NEW.id, 'update',
          json_object('name', OLD.name, 'phone', OLD.phone, 'email', OLD.email),
          json_object('name', NEW.name, 'phone', NEW.phone, 'email', NEW.email), (SELECT actor FROM app_context));
END;
CREATE TRIGGER customers_audit_delete AFTER DELETE ON customers BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, actor)
  VALUES ('customers', OLD.id, 'delete', json_object('name', OLD.name, 'phone', OLD.phone, 'email', OLD.email), (SELECT actor FROM app_context));
END;
CREATE TRIGGER menus_audit_update AFTER UPDATE ON menus BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor)
  VALUES ('menus', NEW.id, 'update', json_object('price_yen', OLD.price_yen, 'active', OLD.active), json_object('price_yen', NEW.price_yen, 'active', NEW.active), (SELECT actor FROM app_context));
END;
