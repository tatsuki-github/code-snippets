-- 楽観ロック（version 列）: 同時更新による「後勝ちの上書き」を防ぐ。更新は常に WHERE で version を照合し、0 行なら競合として扱う。

-- 更新パターン（:id :version :title :body はプレースホルダー）。
-- RETURNING が 1 行返れば成功、0 行なら他者が先に更新済み → 409 を返して最新を再取得させる。
-- UPDATE documents
--    SET title = :title, body = :body, version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
--  WHERE id = :id AND version = :version
-- RETURNING id, version;

-- PostgreSQL への移植: そのまま使える（RETURNING 対応）。updated_at は now() を使う。
