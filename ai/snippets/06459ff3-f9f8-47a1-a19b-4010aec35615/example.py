"""spark_clean の使用例: Bronze の生データを Silver 向けに整える。"""
from pyspark.sql import SparkSession

from spark_clean import drop_exact_duplicates, safe_cast, snake_case_columns, to_jst_date, trim_strings

spark = SparkSession.builder.getOrCreate()
raw = spark.table("dev_sales.bronze.orders")  # CSV 由来で、すべて文字列・列名は 'Order ID' など

silver = (
    raw.transform(snake_case_columns)
    .transform(trim_strings)
    .transform(lambda df: safe_cast(df, {"order_id": "bigint", "amount": "decimal(12,0)", "ordered_at": "timestamp"}))
    .transform(lambda df: to_jst_date(df, "ordered_at", "order_date"))
    .transform(lambda df: drop_exact_duplicates(df, ignore=["_ingested_at", "_source_file", "_batch_id"]))
)
# 変換できなかった値がある行は、Silver に入れずに調べる
silver.filter("size(_cast_errors) > 0").write.mode("append").saveAsTable("dev_sales.ops.orders_cast_errors")
silver.filter("size(_cast_errors) = 0").drop("_cast_errors").write.mode("append").saveAsTable("dev_sales.silver.orders")
