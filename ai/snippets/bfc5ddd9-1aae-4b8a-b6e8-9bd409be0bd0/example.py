"""stream_merge の使用例: 変更イベントのストリームを Silver へ upsert し、件数を運用の表へ残す。"""
from pyspark.sql import SparkSession
from pyspark.sql import functions as F

from stream_merge import append_batch, dedupe_events, run_to_completion, upsert_stream

spark = SparkSession.builder.getOrCreate()
CHECKPOINT = "/Volumes/dev_sales/ops/checkpoints/silver_orders"

# Bronze の表をストリームとして読む（新しく追記された行だけが流れる）
events = spark.readStream.table("dev_sales.bronze.order_events").withColumn("changed_at", F.col("changed_at").cast("timestamp"))
events = dedupe_events(events, ["event_id"], "changed_at", delay="2 hours")  # 取り込み元の再送を除く


def record(batch, batch_id, metrics):
    """バッチごとの件数を、運用の表へ残す（同じバッチが再度流れても、1 行だけ）。"""
    row = batch.sparkSession.createDataFrame([(batch_id, metrics["inserted"], metrics["updated"], metrics["deleted"])], "batch_id long, inserted long, updated long, deleted long")
    append_batch(row.withColumn("at", F.current_timestamp()), "dev_sales.ops.silver_orders_batches", app_id="silver_orders:batches", batch_id=batch_id)


query = upsert_stream(
    events, "dev_sales.silver.orders", keys=["order_id"], checkpoint=CHECKPOINT,
    order_by=["changed_at", "event_id"],
    delete_when="op = 'D'", drop_cols=["op", "event_id"],
    after_merge=record,
)
print(run_to_completion(query, timeout_seconds=3600))  # {'batches': 3, 'last_batch_id': 41}
