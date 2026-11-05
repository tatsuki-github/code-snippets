-- 使用例
UPDATE app_context SET actor = 'user:42' WHERE id = 1;  -- リクエストの開始時に操作者を設定
INSERT INTO orders (customer, amount) VALUES ('株式会社サンプル', 12000);
UPDATE orders SET status = 'paid' WHERE id = 1;

-- 注文 1 の変更履歴（古い順）
SELECT id, action, actor, old_values, new_values FROM audit_log WHERE table_name = 'orders' AND row_id = '1' ORDER BY id;

-- 変更されたフィールドだけを抽出
SELECT a.id, j.key, j.value AS new_value
FROM audit_log a, json_each(a.new_values) j
WHERE a.action = 'update' AND j.value IS NOT json_extract(a.old_values, '$.' || j.key);
