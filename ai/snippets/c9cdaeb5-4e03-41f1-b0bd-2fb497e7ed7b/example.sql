INSERT INTO documents (title, body) VALUES ('仕様書', '初稿');

-- ユーザー A と B が version=1 の同じ文書を開いている
-- A が先に保存 → 成功（version=2 が返る）
UPDATE documents SET body = 'A の更新', version = version + 1 WHERE id = 1 AND version = 1 RETURNING id, version;
-- B が保存 → 0 行（競合）。画面に「他の人が更新しました」と表示して再読み込みさせる
UPDATE documents SET body = 'B の更新', version = version + 1 WHERE id = 1 AND version = 1 RETURNING id, version;
