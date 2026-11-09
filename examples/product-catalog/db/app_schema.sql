-- BtoB 商品情報の版管理と公開予約(product-catalog)。rbac_schema.sql、audit_log.sql を先に適用する。
-- operator = 編集者(版を作る・提出する)、admin = 承認者(承認・非公開)。承認者は自分が作った版を承認できない
INSERT INTO roles (name) VALUES ('admin'), ('operator');
CREATE TABLE products (id TEXT PRIMARY KEY, sku TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
CREATE TABLE product_versions (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products (id), number INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'approved')),
  fields TEXT NOT NULL, author_id INTEGER NOT NULL, approver_id INTEGER, publish_at TEXT, unpublish_at TEXT, created_at TEXT NOT NULL, UNIQUE (product_id, number)
);
CREATE TRIGGER product_versions_audit_update AFTER UPDATE ON product_versions BEGIN
  INSERT INTO audit_log (table_name, row_id, action, old_values, new_values, actor) VALUES ('product_versions', NEW.id, 'update',
    json_object('status', OLD.status, 'publish_at', OLD.publish_at, 'unpublish_at', OLD.unpublish_at), json_object('status', NEW.status, 'publish_at', NEW.publish_at, 'unpublish_at', NEW.unpublish_at), (SELECT actor FROM app_context));
END;
