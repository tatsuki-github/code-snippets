-- mall-coupons。rbac_schema.sql、audit_log.sql を先に適用する。
-- 予約済みの表名(使えない): audit_log, app_context, users, roles, permissions, role_permissions, user_roles, sessions(ログインのセッション)。予約・充電の「セッション」などは別名にする
INSERT INTO roles (name) VALUES ('admin'), ('member');
-- クーポン。rule_json = 利用条件(couponRules の Coupon から id を除いたもの)、claim_required = 受け取り(取得)が必要な限定配布
CREATE TABLE coupons (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, rule_json TEXT NOT NULL, claim_required INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
-- 会員の区分(セグメント)。管理者が設定する
CREATE TABLE member_profiles (user_id INTEGER PRIMARY KEY, segments_json TEXT NOT NULL DEFAULT '[]');
CREATE TABLE claims (user_id INTEGER NOT NULL, coupon_id INTEGER NOT NULL REFERENCES coupons (id), at_ms INTEGER NOT NULL, PRIMARY KEY (user_id, coupon_id));
CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, store TEXT NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL, at_ms INTEGER NOT NULL);
CREATE TABLE redemptions (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders (id), user_id INTEGER NOT NULL, coupon_id INTEGER NOT NULL REFERENCES coupons (id), discount INTEGER NOT NULL, at_ms INTEGER NOT NULL);
CREATE INDEX redemptions_user_coupon ON redemptions (user_id, coupon_id);
