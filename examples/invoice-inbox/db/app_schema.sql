-- 請求書受領(invoice-inbox)。rbac_schema.sql を先に適用し、続けて eventStore の EVENT_STORE_SQL(events / snapshots / projection_checkpoints)を適用する。
-- 状態の正本はイベント(events)。ここにあるのは「参照用の表(プロジェクション)」と、イベントの外にあるデータ(ファイル本体・番号の予約)だけ。
INSERT INTO roles (name) VALUES ('admin'), ('accounting'), ('approver'), ('clerk');

CREATE TABLE files (id TEXT PRIMARY KEY, sha256 TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, size INTEGER NOT NULL, name TEXT NOT NULL, data BLOB NOT NULL);  -- 同じファイルの二重取り込みを防ぐ(sha256 の一意制約)
-- 請求書番号の予約: 「同じ取引先の同じ請求書番号は 1 件だけ」という集約をまたぐルールを、追記と同じトランザクションで守る
CREATE TABLE invoice_numbers (vendor_key TEXT NOT NULL, invoice_no TEXT NOT NULL, invoice_id TEXT NOT NULL, PRIMARY KEY (vendor_key, invoice_no));

-- 参照用の表(プロジェクション)。イベントから何度でも作り直せる
CREATE TABLE invoice_list (
  id TEXT PRIMARY KEY, status TEXT NOT NULL, file_name TEXT NOT NULL, vendor_name TEXT, vendor_key TEXT, invoice_no TEXT, issue_date TEXT, due_date TEXT, total INTEGER,
  required_approvals INTEGER NOT NULL DEFAULT 0, approvals INTEGER NOT NULL DEFAULT 0, warnings TEXT NOT NULL DEFAULT '[]', pay_on TEXT, paid_on TEXT,
  received_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL
);
CREATE INDEX ix_list_status ON invoice_list (status, due_date);
CREATE INDEX ix_list_vendor ON invoice_list (vendor_key);
