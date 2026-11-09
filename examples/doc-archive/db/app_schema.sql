-- doc-archive。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('member');
-- フォルダと文書(木)。inherit = 親のアクセス権を引き継ぐか、deleted_at = ごみ箱(同じ名前を再利用できるよう、有効なものだけで名前を一意にする)
CREATE TABLE nodes (id INTEGER PRIMARY KEY AUTOINCREMENT, parent_id INTEGER REFERENCES nodes (id), kind TEXT NOT NULL CHECK (kind IN ('folder', 'document')), name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200 AND name NOT LIKE '%/%'), inherit INTEGER NOT NULL DEFAULT 1, doc_no TEXT UNIQUE, created_by INTEGER NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT);
CREATE UNIQUE INDEX nodes_unique_name ON nodes (COALESCE(parent_id, 0), name) WHERE deleted_at IS NULL;
-- アクセス権の設定。principal = 'user:ID' / 'group:名前'。allow と deny は view / edit / delete / manage
CREATE TABLE acl (node_id INTEGER NOT NULL REFERENCES nodes (id), principal TEXT NOT NULL, allow TEXT CHECK (allow IN ('view', 'edit', 'delete', 'manage')), deny TEXT CHECK (deny IN ('view', 'edit', 'delete', 'manage')), PRIMARY KEY (node_id, principal), CHECK (allow IS NOT NULL OR deny IS NOT NULL));
CREATE TABLE groups (name TEXT PRIMARY KEY);
CREATE TABLE group_members (group_name TEXT NOT NULL REFERENCES groups (name), user_id INTEGER NOT NULL, PRIMARY KEY (group_name, user_id));
-- 文書の版(本体は別のストレージ。ここは内容のハッシュと大きさ)
CREATE TABLE versions (node_id INTEGER NOT NULL REFERENCES nodes (id), version INTEGER NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL CHECK (size >= 0), uploaded_by INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (node_id, version));
CREATE TRIGGER acl_audit_insert AFTER INSERT ON acl BEGIN
  INSERT INTO audit_log (table_name, row_id, action, new_values, actor) VALUES ('acl', NEW.node_id || ':' || NEW.principal, 'insert', json_object('allow', NEW.allow, 'deny', NEW.deny), (SELECT actor FROM app_context));
END;
CREATE TRIGGER acl_audit_delete AFTER DELETE ON acl BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, actor) VALUES ('acl', OLD.node_id || ':' || OLD.principal, 'delete', json_object('allow', OLD.allow, 'deny', OLD.deny), (SELECT actor FROM app_context));
END;
CREATE TRIGGER nodes_audit_update AFTER UPDATE OF inherit, parent_id, deleted_at ON nodes BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('nodes', NEW.id, 'update', json_object('inherit', OLD.inherit, 'parent_id', OLD.parent_id, 'deleted_at', OLD.deleted_at), json_object('inherit', NEW.inherit, 'parent_id', NEW.parent_id, 'deleted_at', NEW.deleted_at), (SELECT actor FROM app_context));
END;
