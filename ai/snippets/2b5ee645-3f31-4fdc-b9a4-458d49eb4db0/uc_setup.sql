-- Unity Catalog の初期設定（カタログ・スキーマ・ボリューム・権限・行フィルターと列マスク）。
-- 置き換える箇所: カタログ名（prod_sales）、グループ名、保存場所。環境ごと（dev / stg / prod）に実行する。
-- 実行には、メタストアの CREATE CATALOG 権限（またはカタログの所有者）が必要。
-- すべて IF NOT EXISTS / OR REPLACE なので、繰り返し実行できる。

-- 1. カタログとスキーマ（層ごとにスキーマを分ける）
CREATE CATALOG IF NOT EXISTS prod_sales COMMENT '販売データ（本番）';
CREATE SCHEMA IF NOT EXISTS prod_sales.bronze COMMENT '取り込んだままのデータ（値は直さない）';
CREATE SCHEMA IF NOT EXISTS prod_sales.silver COMMENT '型を決め、検査に合格したデータ';
CREATE SCHEMA IF NOT EXISTS prod_sales.gold COMMENT '集計済みのデータ（分析・BI から参照する）';
CREATE SCHEMA IF NOT EXISTS prod_sales.ops COMMENT '隔離した行・運用の記録';
CREATE SCHEMA IF NOT EXISTS prod_sales.landing COMMENT '取り込み元のファイル';

-- 2. ボリューム（取り込み元のファイルと、ストリーミングのチェックポイント）
CREATE VOLUME IF NOT EXISTS prod_sales.landing.files COMMENT '外部から届くファイルの置き場';
CREATE VOLUME IF NOT EXISTS prod_sales.ops.checkpoints COMMENT 'チェックポイント（表ごとにフォルダーを分ける。削除しない）';

-- 3. 権限（グループに付与する。個人には付与しない）
-- データエンジニア: 全層の読み書き
GRANT USE CATALOG ON CATALOG prod_sales TO `data-engineers`;
GRANT USE SCHEMA, SELECT, MODIFY, CREATE TABLE ON SCHEMA prod_sales.bronze TO `data-engineers`;
GRANT USE SCHEMA, SELECT, MODIFY, CREATE TABLE ON SCHEMA prod_sales.silver TO `data-engineers`;
GRANT USE SCHEMA, SELECT, MODIFY, CREATE TABLE ON SCHEMA prod_sales.gold TO `data-engineers`;
GRANT USE SCHEMA, SELECT, MODIFY, CREATE TABLE ON SCHEMA prod_sales.ops TO `data-engineers`;
GRANT READ VOLUME, WRITE VOLUME ON VOLUME prod_sales.landing.files TO `data-engineers`;
GRANT READ VOLUME, WRITE VOLUME ON VOLUME prod_sales.ops.checkpoints TO `data-engineers`;
-- アナリスト: gold だけを読める（bronze / silver には個人情報が残っているため）
GRANT USE CATALOG ON CATALOG prod_sales TO `analysts`;
GRANT USE SCHEMA, SELECT ON SCHEMA prod_sales.gold TO `analysts`;

-- 4. 行フィルター: 自分の担当地域の行だけを見せる（管理者グループは全件）
CREATE OR REPLACE FUNCTION prod_sales.ops.region_filter(region STRING)
RETURNS BOOLEAN
COMMENT '担当地域の行だけを返す行フィルター'
RETURN is_account_group_member('sales-admins')
  OR (region = 'kyushu' AND is_account_group_member('sales-kyushu'))
  OR (region = 'kanto' AND is_account_group_member('sales-kanto'));

-- 5. 列マスク: メールアドレスは、権限のある人以外には伏せて見せる
CREATE OR REPLACE FUNCTION prod_sales.ops.mask_email(email STRING)
RETURNS STRING
COMMENT 'メールアドレスの列マスク（@ より前を伏せる）'
RETURN CASE
  WHEN is_account_group_member('pii-readers') THEN email
  WHEN email IS NULL THEN NULL
  ELSE concat('***', substring(email, instr(email, '@')))
END;

-- 6. 表への適用（表を作った後に実行する）
-- ALTER TABLE prod_sales.gold.sales_by_region SET ROW FILTER prod_sales.ops.region_filter ON (region);
-- ALTER TABLE prod_sales.silver.customers ALTER COLUMN email SET MASK prod_sales.ops.mask_email;

-- 7. 確認
SHOW GRANTS ON SCHEMA prod_sales.gold;
