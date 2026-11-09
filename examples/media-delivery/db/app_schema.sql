-- 動画・電子書籍の配信(media-delivery)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('viewer');
CREATE TABLE contents (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('video', 'ebook')), plans TEXT NOT NULL DEFAULT '[]',
  price_yen INTEGER NOT NULL CHECK (price_yen >= 0), rental_price_yen INTEGER CHECK (rental_price_yen IS NULL OR rental_price_yen >= 0),
  rental_window_days INTEGER NOT NULL DEFAULT 14, rental_play_hours INTEGER NOT NULL DEFAULT 48, published_at TEXT, unpublished_at TEXT
);
-- 視聴の権利。kind ごとに使う列が違う(購入=content_id+at、レンタル=+window_days/play_hours/first_play_at、見放題=plan+from+until)
CREATE TABLE grants (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('purchase', 'rental', 'subscription', 'gift', 'free')),
  content_id TEXT REFERENCES contents (id), plan TEXT, at TEXT, from_at TEXT, until_at TEXT, window_days INTEGER, play_hours INTEGER, first_play_at TEXT,
  grace_days INTEGER NOT NULL DEFAULT 3, cancelled_at TEXT, revoked_at TEXT, price_yen INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX grants_user ON grants (user_id);
CREATE TABLE play_sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, device_id TEXT NOT NULL, content_id TEXT NOT NULL, last_beat_ms INTEGER NOT NULL);
CREATE TRIGGER grants_audit_update AFTER UPDATE ON grants BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('grants', NEW.id, 'update',
    json_object('until_at', OLD.until_at, 'revoked_at', OLD.revoked_at, 'cancelled_at', OLD.cancelled_at), json_object('until_at', NEW.until_at, 'revoked_at', NEW.revoked_at, 'cancelled_at', NEW.cancelled_at), (SELECT actor FROM app_context));
END;
