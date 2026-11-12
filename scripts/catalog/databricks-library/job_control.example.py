"""job_control の使用例: 過去 3 か月分を、排他を取りながら 1 週間ずつ作り直す。"""
from pyspark.sql import SparkSession

from job_control import LeaseHeld, lease, plan_backfill, retry_on_conflict, run_backfill

spark = SparkSession.builder.getOrCreate()
LOCKS, LEDGER = "prod_sales.ops.job_locks", "prod_sales.ops.backfill_ledger"


def rebuild(start, end):
    """1 区間の処理。日付の範囲を置き換えるので、何度実行しても同じ結果になる。"""
    def write():
        (spark.table("prod_sales.silver.orders").filter(f"order_date BETWEEN '{start}' AND '{end}'")
            .groupBy("order_date", "shop").count()
            .write.format("delta").mode("overwrite").option("replaceWhere", f"order_date BETWEEN '{start}' AND '{end}'").saveAsTable("prod_sales.gold.daily_orders"))
    retry_on_conflict(write)  # 日次のジョブと書き込みが重なったら、待ってやり直す


units = plan_backfill("2026-01-01", "2026-03-31", chunk_days=7, newest_first=True)
try:
    with lease(spark, LOCKS, "backfill:daily_orders", ttl_seconds=6 * 3600):  # 同じバックフィルを二重に走らせない
        result = run_backfill(spark, LEDGER, "daily_orders_2026q1", units, rebuild, max_failures=2)
except LeaseHeld:
    raise SystemExit("他の実行が処理中です")

print(result["succeeded"], result["failed"], result["remaining"])
if result["failed"] or result["remaining"]:
    raise RuntimeError(f"終わっていない区間があります（原因を直して、同じ設定で再実行する）: {result['errors']}")
