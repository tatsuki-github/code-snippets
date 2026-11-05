-- 使用例: ユーザーを作成してロールを付与し、実効権限を確認する
INSERT INTO users (email, password_hash) VALUES ('taro@example.com', 'scrypt$...');
INSERT INTO user_roles (user_id, role_id) SELECT u.id, r.id FROM users u, roles r WHERE u.email = 'taro@example.com' AND r.name = 'member';

-- 権限の確認（アプリ側では user_id をプレースホルダーで渡す）
SELECT code FROM user_permissions WHERE user_id = 1 ORDER BY code;

-- 退会（論理削除）: 以後 user_permissions に現れず、同じメールで再登録できる
UPDATE users SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1;

-- 期限切れ・失効セッションの掃除（定期ジョブで実行）
DELETE FROM sessions WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now') OR revoked_at IS NOT NULL;
