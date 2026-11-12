"""cdf_incremental の使用例: Silver で変わった行だけを、下流の表と集計表へ反映する。"""
from pyspark.sql import SparkSession
from pyspark.sql import functions as F

from cdf_incremental import CdfGapError, enable_cdf, full_refresh_aggregate, propagate, refresh_aggregate

spark = SparkSession.builder.getOrCreate()
SOURCE, STATE = "dev_sales.silver.orders", "dev_sales.ops.cdf_checkpoints"
enable_cdf(spark, SOURCE)  # 最初に 1 回だけ（新しく作る表は、TBLPROPERTIES で最初から有効にしておく）

# 1) 行の伝播: 変わった受注だけを、検索用の表へ反映する（削除も伝わる）
result = propagate(
    spark, SOURCE, "dev_sales.gold.orders_search", keys=["order_id"],
    consumer="orders_search", state_table=STATE,
    transform=lambda df: df.withColumn("amount_with_tax", (F.col("amount") * 1.1).cast("decimal(12,0)")).drop("_ingested_at", "_source_file", "_batch_id"),
)
print(result)  # {'status': 'applied', 'from': 12, 'to': 15, 'upserted': 230, 'deleted': 4}

# 2) 集計の更新: 日・店舗ごとの合計と件数を、変更分の足し引きだけで更新する
GROUP, MEASURES = ["order_date", "shop"], {"amount": "amount", "orders": "1"}
try:
    print(refresh_aggregate(spark, SOURCE, "dev_sales.gold.daily_sales_inc", GROUP, MEASURES, consumer="daily_sales_inc", state_table=STATE))
except CdfGapError:
    # 変更データが残っていない（長く止めていた・VACUUM 済み）→ 全件から作り直す
    print(full_refresh_aggregate(spark, SOURCE, "dev_sales.gold.daily_sales_inc", GROUP, MEASURES, consumer="daily_sales_inc", state_table=STATE))
