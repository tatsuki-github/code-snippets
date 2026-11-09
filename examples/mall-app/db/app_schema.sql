-- ショッピングモールの会員アプリ(mall-app)。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('admin'), ('staff'), ('member');
CREATE TABLE idempotency_keys (scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (scope, key));
-- テナント。cinema は映画館(鑑賞で駐車時間を加算する)
CREATE TABLE tenants (id INTEGER PRIMARY KEY, name TEXT NOT NULL, cinema INTEGER NOT NULL DEFAULT 0);
CREATE TABLE parking_sessions (
  id TEXT PRIMARY KEY, ticket_no TEXT NOT NULL UNIQUE, entered_at TEXT NOT NULL, exited_at TEXT, member_id INTEGER REFERENCES users (id),
  status TEXT NOT NULL CHECK (status IN ('parked', 'exited')), fee INTEGER, free_min INTEGER
);
-- レシート。同じテナントの同じレシート番号は 1 回だけ登録でき、駐車の割引に使えるのも 1 回だけ(session_id)
CREATE TABLE receipts (
  id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES users (id), tenant_id INTEGER NOT NULL REFERENCES tenants (id), receipt_no TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0), purchased_at TEXT NOT NULL, session_id TEXT REFERENCES parking_sessions (id), created_by INTEGER NOT NULL,
  UNIQUE (tenant_id, receipt_no)
);
CREATE TABLE coupons (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, tenant_id INTEGER NOT NULL REFERENCES tenants (id), valid_from TEXT NOT NULL, valid_to TEXT NOT NULL,
  per_member INTEGER NOT NULL CHECK (per_member > 0), total_limit INTEGER NOT NULL CHECK (total_limit > 0), issued INTEGER NOT NULL DEFAULT 0 CHECK (issued <= total_limit)
);
CREATE TABLE coupon_claims (id TEXT PRIMARY KEY, coupon_id INTEGER NOT NULL REFERENCES coupons (id), member_id INTEGER NOT NULL REFERENCES users (id), claimed_at TEXT NOT NULL, redeemed_at TEXT, redeemed_by INTEGER);
CREATE TRIGGER parking_audit_update AFTER UPDATE ON parking_sessions BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('parking_sessions', NEW.id, 'update', json_object('status', OLD.status, 'fee', OLD.fee, 'member_id', OLD.member_id), json_object('status', NEW.status, 'fee', NEW.fee, 'member_id', NEW.member_id), (SELECT actor FROM app_context));
END;
