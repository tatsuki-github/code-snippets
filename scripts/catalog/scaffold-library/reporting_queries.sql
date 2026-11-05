-- 売上集計の定番クエリ集（ウィンドウ関数）。sales(id, customer_id, sold_at 'YYYY-MM-DD', amount) を想定。SQLite 3.25+ / PostgreSQL でほぼそのまま動く。
-- name: monthly_revenue_with_mom
-- 月次売上と前月比（%）
WITH monthly AS (
  SELECT substr(sold_at, 1, 7) AS month, SUM(amount) AS revenue FROM sales GROUP BY 1
)
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_revenue,
       CASE WHEN LAG(revenue) OVER (ORDER BY month) > 0
            THEN ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month)) / LAG(revenue) OVER (ORDER BY month), 1) END AS mom_pct
FROM monthly ORDER BY month;

-- name: running_total
-- 日別売上と累計
WITH daily AS (SELECT sold_at AS day, SUM(amount) AS revenue FROM sales GROUP BY 1)
SELECT day, revenue, SUM(revenue) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative FROM daily ORDER BY day;

-- name: top_customers_per_month
-- 月ごとの売上上位 2 顧客（同額は顧客 ID の小さい順で安定させる）
WITH t AS (
  SELECT substr(sold_at, 1, 7) AS month, customer_id, SUM(amount) AS revenue FROM sales GROUP BY 1, 2
), ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY month ORDER BY revenue DESC, customer_id) AS rn FROM t
)
SELECT month, customer_id, revenue, rn FROM ranked WHERE rn <= 2 ORDER BY month, rn;

-- name: latest_sale_per_customer
-- 顧客ごとの最新の売上 1 件（同日は id の大きい方）
SELECT customer_id, id, sold_at, amount FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY sold_at DESC, id DESC) AS rn FROM sales
) WHERE rn = 1 ORDER BY customer_id;

-- name: repeat_customers
-- 2 回以上購入した顧客と、初回〜最終購入日
SELECT customer_id, COUNT(*) AS purchases, MIN(sold_at) AS first_sale, MAX(sold_at) AS last_sale
FROM sales GROUP BY customer_id HAVING COUNT(*) >= 2 ORDER BY purchases DESC, customer_id;
