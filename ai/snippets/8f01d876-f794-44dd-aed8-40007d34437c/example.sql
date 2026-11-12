-- system_tables_monitoring.sql の使い方。
-- 1) SQL エディターで、必要なクエリを貼り付けて実行する。:days などは入力欄に値を入れる（例: days = 30）。
-- 2) ダッシュボードやアラートにする場合は、クエリを保存してスケジュールを付ける。
--    例: 「4. ジョブの失敗率」を毎朝実行し、failure_rate > 0.2 の行があれば通知する。
-- 3) 最初に、列が自分の環境にあるかを確かめる:
DESCRIBE TABLE system.billing.usage;
DESCRIBE TABLE system.lakeflow.job_run_timeline;

-- 日次の費用が前日の 1.5 倍を超えた日を探す（アラートの条件の例）
WITH daily AS (
  SELECT u.usage_date, SUM(u.usage_quantity * p.pricing.default) AS list_cost
  FROM system.billing.usage AS u
  JOIN system.billing.list_prices AS p
    ON u.sku_name = p.sku_name AND u.cloud = p.cloud AND u.usage_unit = p.usage_unit
    AND u.usage_end_time >= p.price_start_time AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
  WHERE u.usage_date >= date_sub(current_date(), 14)
  GROUP BY u.usage_date
)
SELECT usage_date, list_cost, ratio_to_previous_day
FROM (
  SELECT usage_date, ROUND(list_cost, 0) AS list_cost, ROUND(list_cost / LAG(list_cost) OVER (ORDER BY usage_date), 2) AS ratio_to_previous_day
  FROM daily
) AS with_ratio
WHERE ratio_to_previous_day > 1.5
ORDER BY usage_date DESC;
