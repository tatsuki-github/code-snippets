-- 価格査定(price-quote)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('buyer'), ('appraiser'), ('approver');
CREATE TABLE sequences (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);

CREATE TABLE products (
  sku TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0), active INTEGER NOT NULL DEFAULT 1,
  price_updated_at TEXT NOT NULL
);
-- 価格の履歴(追記専用): 見積に使った価格を後から確認できる
CREATE TABLE price_history (id INTEGER PRIMARY KEY, sku TEXT NOT NULL, price INTEGER NOT NULL, feed_id TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX ix_price_history_sku ON price_history (sku, id);
CREATE TRIGGER price_history_no_update BEFORE UPDATE ON price_history BEGIN SELECT RAISE(ABORT, 'price_history is append-only'); END;
CREATE TRIGGER price_history_no_delete BEFORE DELETE ON price_history BEGIN SELECT RAISE(ABORT, 'price_history is append-only'); END;

-- 取り込み(フィード): 取り込み → 差分と異常の確認 → 承認 → 反映。同じファイル(SHA-256)は二重に取り込めない
CREATE TABLE feeds (
  id TEXT PRIMARY KEY, supplier TEXT NOT NULL, file_name TEXT NOT NULL, file_hash TEXT NOT NULL, base_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('staged', 'applied', 'rejected')), blocked INTEGER NOT NULL,
  diff TEXT NOT NULL CHECK (json_valid(diff)), anomalies TEXT NOT NULL CHECK (json_valid(anomalies)), row_issues TEXT NOT NULL CHECK (json_valid(row_issues)),
  uploaded_by INTEGER NOT NULL, decided_by INTEGER, ack_reason TEXT, created_at TEXT NOT NULL, decided_at TEXT
);

CREATE UNIQUE INDEX ux_feeds_hash ON feeds (file_hash) WHERE status <> 'rejected';   -- 却下したファイルは(直して出し直すために)再度取り込める

-- 査定ルール(版つき・不変)。見積は発行時点の最新版を使い、版番号を見積に残す
CREATE TABLE rulesets (version INTEGER PRIMARY KEY, rules TEXT NOT NULL CHECK (json_valid(rules)), created_by INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TRIGGER rulesets_no_update BEFORE UPDATE ON rulesets BEGIN SELECT RAISE(ABORT, 'rulesets are immutable'); END;
CREATE TRIGGER rulesets_no_delete BEFORE DELETE ON rulesets BEGIN SELECT RAISE(ABORT, 'rulesets are immutable'); END;

CREATE TABLE quotes (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer TEXT NOT NULL, tier TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('issued', 'accepted', 'cancelled')),
  ruleset_version INTEGER NOT NULL REFERENCES rulesets (version), lines TEXT NOT NULL CHECK (json_valid(lines)), warnings TEXT NOT NULL CHECK (json_valid(warnings)),
  total INTEGER NOT NULL, valid_until TEXT NOT NULL, created_by INTEGER NOT NULL, created_at TEXT NOT NULL, accepted_by INTEGER, accepted_at TEXT
);
CREATE TRIGGER quotes_audit_update AFTER UPDATE ON quotes BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('quotes', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status), (SELECT actor FROM app_context));
END;
CREATE TRIGGER feeds_audit_update AFTER UPDATE ON feeds BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('feeds', NEW.id, 'update', json_object('status', OLD.status), json_object('status', NEW.status, 'ack', NEW.ack_reason), (SELECT actor FROM app_context));
END;
