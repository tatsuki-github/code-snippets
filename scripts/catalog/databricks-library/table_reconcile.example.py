"""table_reconcile の使用例: DWH からの移行で、新旧の表が一致することを確かめる。"""
from pyspark.sql import SparkSession

from table_reconcile import column_profile, compare_profiles, profile_from_row, profile_query, reconcile, to_markdown

spark = SparkSession.builder.getOrCreate()

# A) 行単位の突き合わせ（移行元を JDBC / フェデレーションで読める場合）
legacy = spark.table("legacy_dwh.sales.orders").filter("order_date = '2026-04-01'")
migrated = spark.table("prod_sales.silver.orders").filter("order_date = '2026-04-01'")
result = reconcile(
    legacy, migrated, keys=["order_id"],
    tolerance={"amount": 0.005, "ordered_at": 1},   # 金額は 0.005 未満の丸め差、日時は 1 秒以内を一致とみなす
    trim_strings=True, empty_as_null=True,          # 移行元は固定長の文字列で、空文字を NULL として持つ
)
print(to_markdown(result, title="受注（2026-04-01）の突合"))
if not result["passed"]:
    raise RuntimeError("新旧のデータが一致しません")

# B) 集計での比較（移行元の全件を持ってこられない場合）
sql = profile_query("sales.orders", numeric_cols=["amount"], other_cols=["status", "order_date"])
print(sql)  # これを移行元のデータベースで実行し、結果の 1 行を dict にする
legacy_row = {"_rows": 50000, "amount__nulls": 0, "amount__distinct": 4211, "amount__sum": 123456789, "amount__min": 0, "amount__max": 980000, "status__nulls": 0, "status__distinct": 4, "status__min": "cancelled", "status__max": "shipped", "order_date__nulls": 0, "order_date__distinct": 30, "order_date__min": "2026-04-01", "order_date__max": "2026-04-30"}
diffs = compare_profiles(profile_from_row(legacy_row), column_profile(spark.table("prod_sales.silver.orders"), ["amount", "status", "order_date"]), tolerance=0.5)
print(diffs)  # [] なら一致
