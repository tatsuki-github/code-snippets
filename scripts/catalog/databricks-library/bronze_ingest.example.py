"""bronze_ingest の使用例。"""
from pyspark.sql import SparkSession

from bronze_ingest import autoloader_options, ingest_batch, read_autoloader, read_files, write_bronze_stream

spark = SparkSession.builder.getOrCreate()
LANDING = "/Volumes/dev_sales/landing/orders"

# A) 日次の一括取り込み（その日のフォルダーを読み、バッチ ID = 日付で置き換える）
target_date = "2026-04-01"
df = read_files(spark, f"{LANDING}/{target_date}/", "csv", "order_id STRING, amount STRING, ordered_at STRING")  # Bronze は文字列のまま
print(ingest_batch(spark, df, "dev_sales.bronze.orders", batch_id=target_date))  # 再実行しても同じ日の行が置き換わるだけ

# B) Auto Loader（新しく置かれたファイルだけを取り込む）。Databricks 上で実行する
options = autoloader_options("json", "/Volumes/dev_sales/ops/checkpoints/bronze_events/_schema", schema_hints="occurred_at TIMESTAMP", evolution_mode="rescue")
stream = read_autoloader(spark, "/Volumes/dev_sales/landing/events/", options)
query = write_bronze_stream(stream, "dev_sales.bronze.events", "/Volumes/dev_sales/ops/checkpoints/bronze_events", batch_id="run-20260401-0900")
query.awaitTermination()  # availableNow なので、たまっている分を処理したら終わる
