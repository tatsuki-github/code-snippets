"""scd2_history の使用例: 順序がばらばらに届く変更イベントから、顧客の履歴を正しく保つ。"""
from pyspark.sql import SparkSession

from scd2_history import apply_events, check_history

spark = SparkSession.builder.getOrCreate()

# CDC のイベント（op: I / U / D、changed_at: 業務上の変更日時、lsn: 取り込み元の連番）。
# 1 回分に同じ顧客の変更が何件あってもよく、前日以前の変更が混ざっていてもよい
events = spark.table("dev_sales.bronze.customer_changes").filter("_batch_id = '2026-04-02'").select("customer_id", "name", "address", "rank", "op", "changed_at", "lsn")

metrics = apply_events(
    spark, events, "dev_sales.silver.customers_history", keys=["customer_id"],
    effective_col="changed_at",
    tracked_cols=["name", "address", "rank"],
    delete_when="op = 'D'",
    sequence_col="lsn",          # 同じ日時の変更は、連番が大きいものを採用する
    drop_cols=["op", "lsn"],
)
print(metrics)  # {'keys': 120, 'inserted': 135, 'updated': 118, 'deleted': 0}

problems = check_history(spark.table("dev_sales.silver.customers_history"), ["customer_id"])
assert not any(problems.values()), problems  # 期間の重なり・現在の版の重複がないこと
