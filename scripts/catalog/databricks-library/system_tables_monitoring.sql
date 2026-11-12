-- Databricks のシステムテーブルを使った、費用と運用の監視クエリ集。
-- 前提: Unity Catalog でシステムスキーマ（system.billing / system.lakeflow / system.query / system.access）が有効で、
--       実行する人に SELECT 権限があること。SQL ウェアハウスで実行する。
-- 金額は定価（list price）での概算。契約の割引は反映されない。
-- :days などの :name はパラメーター（SQL エディターの入力欄、または Statement Execution API の parameters で渡す）。
-- システムテーブルの列は Databricks の更新で増減する。使う前に DESCRIBE TABLE で列を確かめる。

-- 1. 日別・製品別の費用（直近 :days 日）
SELECT
  u.usage_date,
  u.billing_origin_product AS product,
  SUM(u.usage_quantity) AS dbus,
  ROUND(SUM(u.usage_quantity * p.pricing.default), 0) AS list_cost
FROM system.billing.usage AS u
JOIN system.billing.list_prices AS p
  ON u.sku_name = p.sku_name
  AND u.cloud = p.cloud
  AND u.usage_unit = p.usage_unit
  AND u.usage_end_time >= p.price_start_time
  AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
WHERE u.usage_date >= date_sub(current_date(), :days)
GROUP BY u.usage_date, u.billing_origin_product
ORDER BY u.usage_date DESC, list_cost DESC;

-- 2. 費用の大きいジョブ（直近 :days 日・上位 20 件）
WITH job_names AS (
  SELECT workspace_id, job_id, name
  FROM (
    SELECT workspace_id, job_id, name, ROW_NUMBER() OVER (PARTITION BY workspace_id, job_id ORDER BY change_time DESC) AS rn
    FROM system.lakeflow.jobs
  ) AS latest
  WHERE rn = 1
)
SELECT
  u.workspace_id,
  u.usage_metadata.job_id AS job_id,
  j.name AS job_name,
  SUM(u.usage_quantity) AS dbus,
  ROUND(SUM(u.usage_quantity * p.pricing.default), 0) AS list_cost
FROM system.billing.usage AS u
JOIN system.billing.list_prices AS p
  ON u.sku_name = p.sku_name
  AND u.cloud = p.cloud
  AND u.usage_unit = p.usage_unit
  AND u.usage_end_time >= p.price_start_time
  AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
LEFT JOIN job_names AS j
  ON u.workspace_id = j.workspace_id AND u.usage_metadata.job_id = j.job_id
WHERE u.usage_date >= date_sub(current_date(), :days)
  AND u.usage_metadata.job_id IS NOT NULL
GROUP BY u.workspace_id, u.usage_metadata.job_id, j.name
ORDER BY list_cost DESC
LIMIT 20;

-- 3. タグ別の費用（案件・環境ごとの内訳。タグのない利用は '(タグなし)'）
SELECT
  COALESCE(u.custom_tags['project'], '(タグなし)') AS project,
  COALESCE(u.custom_tags['env'], '(タグなし)') AS env,
  ROUND(SUM(u.usage_quantity * p.pricing.default), 0) AS list_cost
FROM system.billing.usage AS u
JOIN system.billing.list_prices AS p
  ON u.sku_name = p.sku_name
  AND u.cloud = p.cloud
  AND u.usage_unit = p.usage_unit
  AND u.usage_end_time >= p.price_start_time
  AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
WHERE u.usage_date >= date_sub(current_date(), :days)
GROUP BY ALL
ORDER BY list_cost DESC;

-- 4. ジョブの失敗率と実行時間（直近 :days 日。失敗の多い順）
WITH runs AS (
  SELECT
    workspace_id,
    job_id,
    run_id,
    MIN(period_start_time) AS started_at,
    MAX(period_end_time) AS ended_at,
    MAX_BY(result_state, period_end_time) AS result_state
  FROM system.lakeflow.job_run_timeline
  WHERE period_start_time >= date_sub(current_date(), :days)
  GROUP BY workspace_id, job_id, run_id
)
SELECT
  workspace_id,
  job_id,
  COUNT(*) AS runs,
  SUM(CASE WHEN result_state IN ('FAILED', 'ERROR', 'TIMED_OUT') THEN 1 ELSE 0 END) AS failed_runs,
  ROUND(AVG(CASE WHEN result_state IN ('FAILED', 'ERROR', 'TIMED_OUT') THEN 1.0 ELSE 0.0 END), 3) AS failure_rate,
  ROUND(AVG(timestampdiff(SECOND, started_at, ended_at)) / 60, 1) AS avg_minutes,
  ROUND(MAX(timestampdiff(SECOND, started_at, ended_at)) / 60, 1) AS max_minutes
FROM runs
WHERE result_state IS NOT NULL
GROUP BY workspace_id, job_id
HAVING COUNT(*) >= 3
ORDER BY failure_rate DESC, runs DESC;

-- 5. 遅い問い合わせ（SQL ウェアハウス。直近 :days 日で :min_seconds 秒以上かかったもの）
SELECT
  start_time,
  executed_by,
  compute.warehouse_id AS warehouse_id,
  ROUND(total_duration_ms / 1000, 1) AS seconds,
  read_rows,
  ROUND(read_bytes / 1024 / 1024 / 1024, 2) AS read_gb,
  produced_rows,
  LEFT(statement_text, 200) AS statement_head
FROM system.query.history
WHERE start_time >= date_sub(current_date(), :days)
  AND execution_status = 'FINISHED'
  AND total_duration_ms >= :min_seconds * 1000
ORDER BY total_duration_ms DESC
LIMIT 50;

-- 6. ある表を参照している下流の表（変更の影響範囲の確認）
SELECT
  target_table_full_name AS downstream_table,
  entity_type,
  MAX(event_time) AS last_seen
FROM system.access.table_lineage
WHERE source_table_full_name = :table_full_name
  AND target_table_full_name IS NOT NULL
  AND event_time >= date_sub(current_date(), 90)
GROUP BY target_table_full_name, entity_type
ORDER BY last_seen DESC;
