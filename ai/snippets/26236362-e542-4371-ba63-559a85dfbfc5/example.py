"""dq_checks の使用例: Bronze → Silver の間で検査し、不合格の行を隔離する。"""
from pyspark.sql import SparkSession

from dq_checks import DataQualityError, apply_rules, between, enforce, expr, in_set, matches, not_null, split, summarize, unique

spark = SparkSession.builder.getOrCreate()
orders = spark.table("dev_sales.bronze.orders")

RULES = [
    not_null("order_id"),
    unique(["order_id"]),
    between("amount", low=0),
    in_set("status", ["new", "paid", "shipped", "cancelled"]),
    matches("postal_code", r"\d{3}-?\d{4}", severity="warn"),  # 警告は記録だけして通す
    expr("shipped_after_ordered", "shipped_at IS NULL OR shipped_at >= ordered_at"),
]

checked = apply_rules(orders, RULES).cache()  # 集計と書き込みで 2 回使うので保持する
summary = summarize(checked, RULES)
valid, quarantine = split(checked)

quarantine.write.mode("append").saveAsTable("dev_sales.ops.orders_quarantine")  # 捨てずに残し、原因を調べられるようにする
try:
    enforce(summary, max_error_ratio=0.01)  # 不合格が 1% を超えたら、Silver を更新せずにジョブを失敗させる
except DataQualityError as error:
    print(error.summary)
    raise
valid.write.mode("append").saveAsTable("dev_sales.silver.orders")
checked.unpersist()
