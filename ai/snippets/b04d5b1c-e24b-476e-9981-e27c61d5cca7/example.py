"""dlt_pipeline の使い方（設定とテストの例）。

1. dlt_pipeline.py と dq_checks.py を、パイプラインのソースと同じフォルダーに置く。
2. パイプラインの定義（databricks.yml の resources.pipelines）で、ソースと設定を指定する:

     libraries:
       - file: { path: ../src/pipelines/dlt_pipeline.py }
     configuration:
       pipeline.orders_path: /Volumes/dev_sales/landing/orders
       pipeline.customers_path: /Volumes/dev_sales/landing/customers
     catalog: dev_sales
     schema: sales          # テーブルはこのスキーマに作られる

3. 検査の合否の件数は、パイプラインのイベントログ（event_log）で確認する。

変換の中身は、ローカルの PySpark でテストできる（下の例）。
"""
from pyspark.sql import SparkSession

from dlt_pipeline import daily_sales, shape_orders

spark = SparkSession.builder.getOrCreate()
bronze = spark.createDataFrame(
    [("1", "10", "3", "1,200", " PAID ", "2026-03-31 15:30:00", None, "a.json")],
    "order_id string, customer_id string, shop_id string, amount string, status string, ordered_at string, _ingested_at timestamp, _source_file string",
)
silver = shape_orders(bronze)
silver.show()  # amount=1200, status='paid', order_date=2026-04-01（日本時間）
daily_sales(silver).show()
