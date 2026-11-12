"""pii_erasure の使用例: 削除依頼を、取り込みから集計までのすべての表に反映する。"""
from pyspark.sql import SparkSession

from pii_erasure import Target, erase_subjects, pseudonymize, purge_statements, verify_erased

spark = SparkSession.builder.getOrCreate()

# 個人のデータを持つ表を、上流から下流まですべて登録する（1 か所で管理し、表を増やしたら必ず足す）
TARGETS = [
    Target("prod_sales.bronze.customers", "customer_id"),
    Target("prod_sales.silver.customers_history", "customer_id"),
    Target("prod_sales.silver.inquiries", "customer_id"),
    # 受注は売上の集計に必要なので行は残し、個人を特定できる列だけを消す
    Target("prod_sales.silver.orders", "customer_id", mode="anonymize", anonymize={"shipping_name": None, "shipping_address": None, "phone": None, "customer_id": -1}),
]
subjects = ["100234", "100871"]

print(erase_subjects(spark, TARGETS, subjects, request_id="REQ-2026-0412", dry_run=True))  # 先に件数を確認する
result = erase_subjects(spark, TARGETS, subjects, request_id="REQ-2026-0412", log_table="prod_sales.ops.erasure_log")
assert verify_erased(spark, TARGETS, subjects) == {}, "現在の版に残っている表があります"

# 古い版のファイルを物理的に消す（保持期間を過ぎてから消える。週次の保守ジョブで実行してもよい）
for statement in purge_statements(TARGETS):
    spark.sql(statement)

# 分析用には、最初から仮名化した表を渡す
secret = dbutils.secrets.get("pii", "pseudonym-key")  # noqa: F821 - Databricks のノートブックで実行する
pseudonymize(spark.table("prod_sales.silver.customers"), ["email", "phone"], secret=secret).write.mode("overwrite").saveAsTable("prod_sales.gold.customers_pseudonymized")
