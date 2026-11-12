"""delta_maintenance の使用例: 週次のジョブで、外部テーブルを保守する。"""
from pyspark.sql import SparkSession

from delta_maintenance import MaintenancePolicy, run_for_tables

spark = SparkSession.builder.getOrCreate()
tables = ["prod_sales.silver.orders", "prod_sales.silver.customers_history", "prod_sales.gold.daily_sales"]

# まず計画だけを確認する
for r in run_for_tables(spark, tables, dry_run=True):
    print(r["table"], r.get("statements"), r.get("reasons"), r.get("error"))

results = run_for_tables(spark, tables, MaintenancePolicy(retention_hours=24 * 14))  # タイムトラベルを 14 日分残す
failed = [r for r in results if "error" in r]
if failed:
    raise RuntimeError(f"保守に失敗した表があります: {failed}")
