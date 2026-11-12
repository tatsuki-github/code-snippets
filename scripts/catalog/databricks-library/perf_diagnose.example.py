"""perf_diagnose の使用例: 終わらない結合を調べて直す。"""
from pyspark.sql import SparkSession

from perf_diagnose import key_skew, layout_advice, plan_findings, salted_join

spark = SparkSession.builder.getOrCreate()
events = spark.table("prod_sales.silver.events")          # 20 億行
customers = spark.table("prod_sales.silver.customers")    # 500 万行

# 1) 結合キーの偏りを調べる
skew = key_skew(events, ["customer_id"])
print(skew["max_share"], skew["top"][:3])  # 例: 0.41 … 1 つの顧客（未ログインを表す 0 など）が 4 割を占めている

# 2) 実行計画の問題点
joined = events.join(customers, "customer_id")
for finding in plan_findings(joined):
    print(finding["issue"], "-", finding["detail"], "→", finding["advice"])

# 3) 偏りへの対処: 偏ったキーを 32 個に散らして結合する（結果は同じ）
if skew["skewed"]:
    joined = salted_join(events, customers, ["customer_id"], buckets=32)

# 4) 表の区切り方の見直し
detail = spark.sql("DESCRIBE DETAIL prod_sales.silver.events").collect()[0].asDict()
days = spark.table("prod_sales.silver.events").select("event_date").distinct().count()
for line in layout_advice(detail, partition_count=days):
    print(line)
