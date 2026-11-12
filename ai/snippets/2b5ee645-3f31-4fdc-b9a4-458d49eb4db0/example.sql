-- uc_setup.sql の確認用の問い合わせ（適用後に、それぞれのグループの利用者で実行する）。

-- アナリスト: gold は読めて、silver は読めないこと
SELECT count(*) FROM prod_sales.gold.daily_sales;
-- SELECT count(*) FROM prod_sales.silver.orders;  -- → 権限エラーになること

-- 行フィルター: 担当地域の行だけが返ること
SELECT region, count(*) FROM prod_sales.gold.sales_by_region GROUP BY region;

-- 列マスク: pii-readers 以外には '***@example.com' の形で返ること
SELECT email FROM prod_sales.silver.customers LIMIT 5;

-- 付与されている権限の一覧
SHOW GRANTS ON CATALOG prod_sales;
SHOW GRANTS `analysts` ON SCHEMA prod_sales.gold;
