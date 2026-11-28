-- Migration number: 0001 	 items と item_tags（d1Repository.ts 用）
-- 置き場所: migrations/0001_init.sql（wrangler.json の d1_databases[].migrations_dir）
-- 作成: npx wrangler d1 migrations create <DB 名> init → 中身をこのファイルに置き換える
-- 適用: npx wrangler d1 migrations apply <DB 名> --local（確認）→ --remote（本番）
-- 注意: D1 はマイグレーションを 1 トランザクションで実行するので BEGIN / COMMIT は書かない。
--       適用済みのファイルは書き換えず、変更は 0002_*.sql として足す。外部キーは D1 では既定で有効。

CREATE TABLE items (
  id          TEXT    PRIMARY KEY NOT NULL,
  owner_id    TEXT    NOT NULL,
  name        TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  description TEXT    CHECK (description IS NULL OR length(description) <= 2000),
  version     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at  TEXT    NOT NULL, -- ISO 8601（UTC・ミリ秒つき）。文字列の比較で並ぶ
  updated_at  TEXT    NOT NULL,
  UNIQUE (owner_id, name)
);

-- 一覧（owner_id で絞り、created_at, id の順に並べるキーセット方式のページング）
CREATE INDEX idx_items_owner_created ON items (owner_id, created_at, id);

CREATE TABLE item_tags (
  item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  tag     TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 50),
  PRIMARY KEY (item_id, tag)
) WITHOUT ROWID;

-- タグからの逆引き（WHERE tag = ? で item を探す場合）
CREATE INDEX idx_item_tags_tag ON item_tags (tag, item_id);
