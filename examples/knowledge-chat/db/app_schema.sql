-- 社内ナレッジ検索チャット(knowledge-chat)の業務テーブル。rbac_schema.sql(ユーザー)を先に適用する。
-- テナント(会社)ごとにデータを分離する。tenant_id を持たないテーブルは users / tenants のみ。
INSERT INTO roles (name) VALUES ('admin'), ('member');

CREATE TABLE tenants (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
-- 1 ユーザーは 1 テナントに所属する(複数所属が必要になったら PK を (user_id, tenant_id) に変える)
CREATE TABLE memberships (
  user_id   INTEGER PRIMARY KEY REFERENCES users (id),
  tenant_id TEXT NOT NULL REFERENCES tenants (id)
);

CREATE TABLE documents (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants (id),
  title           TEXT NOT NULL,
  body            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('active', 'quarantined')),  -- quarantined=インジェクションの疑い。管理者が承認するまで検索に出さない
  injection_score INTEGER NOT NULL DEFAULT 0,
  created_by      INTEGER NOT NULL REFERENCES users (id),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at      TEXT
);
CREATE INDEX ix_documents_tenant ON documents (tenant_id, deleted_at);

CREATE TABLE chunks (
  id          TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL REFERENCES tenants (id),
  document_id TEXT NOT NULL REFERENCES documents (id),
  ord         INTEGER NOT NULL,
  text        TEXT NOT NULL,
  embedding   TEXT NOT NULL  -- JSON 配列。数千チャンクを超えたらベクトル DB(Qdrant 等)へ移す
);
CREATE INDEX ix_chunks_tenant ON chunks (tenant_id);

-- 質問と回答の記録(費用・品質の確認用)。cost_micro は 1/1,000,000 通貨単位の整数
CREATE TABLE qa_log (
  id            INTEGER PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES tenants (id),
  user_id       INTEGER NOT NULL REFERENCES users (id),
  day           TEXT NOT NULL,   -- JST の日付
  question      TEXT NOT NULL,
  grounded      INTEGER NOT NULL,
  flagged       TEXT,            -- 出力検査で見つかった問題(あれば)
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_micro    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX ix_qa_tenant_day ON qa_log (tenant_id, day);
