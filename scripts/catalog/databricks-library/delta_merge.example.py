"""delta_merge の使用例: 変更データを Silver へ反映し、顧客マスターの履歴を SCD Type 2 で持つ。"""
from pyspark.sql import SparkSession

from delta_merge import scd2_as_of, scd2_merge, upsert

spark = SparkSession.builder.getOrCreate()

# 1) 受注の増分（CDC: op が I / U / D、同じ注文が複数回届くことがある）
changes = spark.table("dev_sales.bronze.order_changes").filter("_batch_id = '2026-04-01'")
metrics = upsert(
    spark, changes, "dev_sales.silver.orders", keys=["order_id"],
    order_by="changed_at",            # 同じ注文は最新の変更だけを反映する
    delete_when="op = 'D'",
    drop_cols=["op", "_batch_id"],
    ignore_changes_in=["_ingested_at"],  # 取り込み日時だけが違う行は更新しない（不要な書き換えを避ける）
)
print(metrics)  # {'inserted': 120, 'updated': 15, 'deleted': 2}。同じ入力で再実行すると、すべて 0 になる

# 2) 顧客マスター（毎日の全件）。住所やランクが変わったら履歴を残す
customers = spark.table("dev_sales.bronze.customers_snapshot").filter("snapshot_date = '2026-04-01'").drop("snapshot_date", "_batch_id")
scd2_merge(
    spark, customers, "dev_sales.silver.customers_history", keys=["customer_id"],
    effective_col="updated_at", tracked_cols=["name", "address", "rank"],
    snapshot=True, as_of="2026-04-01 00:00:00",  # 全件に含まれなくなった顧客は、この日時で閉じる
)

# 受注時点の顧客情報で集計する（その日に有効だった版を使う）
at_march_end = scd2_as_of(spark.table("dev_sales.silver.customers_history"), "2026-03-31 23:59:59")
