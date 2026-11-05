-- PostgreSQL: キーセットページネーション（OFFSET を使わず、深いページでも一定速度）。
-- 並び順は (created_at DESC, id DESC) の複合キー。同一時刻の行でも順序が安定する。

-- 推奨インデックス
CREATE INDEX IF NOT EXISTS posts_created_at_id_idx ON posts (created_at DESC, id DESC);

-- 1 ページ目（:page_size + 1 件取得し、余った 1 件で「次ページあり」を判定する）
SELECT id, title, created_at
FROM posts
ORDER BY created_at DESC, id DESC
LIMIT :page_size + 1;

-- 2 ページ目以降（前ページ最後の行の created_at / id を :last_created_at / :last_id に渡す）
SELECT id, title, created_at
FROM posts
WHERE (created_at, id) < (:last_created_at, :last_id)
ORDER BY created_at DESC, id DESC
LIMIT :page_size + 1;
