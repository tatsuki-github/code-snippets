-- メッセージ配信管理(msg-delivery)の業務テーブル。rbac_schema.sql、audit_log.sql を先に適用する。
INSERT INTO roles (name) VALUES ('member');   -- システム上の役割は 1 種類。権限は組織・アカウント単位のロールで決める

CREATE TABLE orgs (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')), created_at TEXT NOT NULL);
-- 1 ユーザーは 1 組織に所属。owner は組織内のすべての配信アカウントの管理者を兼ねる
CREATE TABLE org_members (user_id INTEGER PRIMARY KEY REFERENCES users (id), org_id TEXT NOT NULL REFERENCES orgs (id), org_role TEXT NOT NULL CHECK (org_role IN ('owner', 'member')));
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs (id), name TEXT NOT NULL,
  sdk_key TEXT NOT NULL UNIQUE,                 -- 配信 SDK を埋め込むサイトが使う公開キー(秘密ではない)
  channel_secret TEXT NOT NULL,                 -- メッセージ基盤の Webhook 署名鍵(暗号化して保存)
  allowed_origins TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allowed_origins))
);
CREATE TABLE account_roles (account_id TEXT NOT NULL REFERENCES accounts (id), user_id INTEGER NOT NULL REFERENCES users (id), role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')), PRIMARY KEY (account_id, user_id));

-- 招待リンク(magicLink の保存先)。トークンそのものは保存せずハッシュだけ。取り出しと削除を DELETE ... RETURNING で不可分に行う
CREATE TABLE invitations (token_hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, org_id TEXT NOT NULL REFERENCES orgs (id), email TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload)), expires_at INTEGER NOT NULL, invited_by INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX ix_invitations_org ON invitations (org_id);
CREATE TABLE emails (id INTEGER PRIMARY KEY, to_email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);  -- 送信待ち(メール送信は別ワーカー)

CREATE TABLE mfa (user_id INTEGER PRIMARY KEY REFERENCES users (id), secret_enc TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, last_step INTEGER NOT NULL DEFAULT 0, recovery TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(recovery)), created_at TEXT NOT NULL);

CREATE TABLE popups (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts (id), name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  trigger TEXT NOT NULL CHECK (json_valid(trigger)), url_patterns TEXT NOT NULL CHECK (json_valid(url_patterns)), cap TEXT NOT NULL CHECK (json_valid(cap)), design TEXT NOT NULL CHECK (json_valid(design)),
  starts_at INTEGER, ends_at INTEGER, version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX ix_popups_account ON popups (account_id, status);
CREATE TABLE impressions (popup_id TEXT NOT NULL REFERENCES popups (id), visitor_id TEXT NOT NULL, shown_at INTEGER NOT NULL);
CREATE INDEX ix_impr ON impressions (popup_id, visitor_id, shown_at);

CREATE TABLE webhook_events (source TEXT NOT NULL, event_id TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), PRIMARY KEY (source, event_id));
CREATE TABLE delivery_stats (account_id TEXT NOT NULL REFERENCES accounts (id), day TEXT NOT NULL, delivered INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0, clicked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account_id, day));

CREATE TRIGGER popups_audit_insert AFTER INSERT ON popups BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('popups', NEW.id, 'insert', json_object('status', NEW.status, 'name', NEW.name), (SELECT actor FROM app_context));
END;
CREATE TRIGGER popups_audit_update AFTER UPDATE ON popups BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('popups', NEW.id, 'update', json_object('status', OLD.status, 'version', OLD.version), json_object('status', NEW.status, 'version', NEW.version), (SELECT actor FROM app_context));
END;
CREATE TRIGGER account_roles_audit AFTER INSERT ON account_roles BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('account_roles', NEW.account_id || ':' || NEW.user_id, 'insert', json_object('role', NEW.role), (SELECT actor FROM app_context));
END;
CREATE TRIGGER account_roles_audit_u AFTER UPDATE ON account_roles BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('account_roles', NEW.account_id || ':' || NEW.user_id, 'update', json_object('role', OLD.role), json_object('role', NEW.role), (SELECT actor FROM app_context));
END;
