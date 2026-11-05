-- 一覧検索の DB 側フィルタ用列 + pg_trgm（ILIKE 部分一致のインデックス支援）
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE "Page" ADD COLUMN "searchDocument" TEXT NOT NULL DEFAULT '';

-- 既存行の簡易バックフィル（JSON テキスト化のため完全一致ではないが、移行直後の検索を可能にする）
UPDATE "Page"
SET
  "searchDocument" = lower(
    COALESCE("title", '') || E'\n' || COALESCE("contentMarkdown", '') || E'\n' || COALESCE(("properties")::text, '')
  );

CREATE INDEX "Page_searchDocument_trgm_idx" ON "Page" USING gin ("searchDocument" gin_trgm_ops);
