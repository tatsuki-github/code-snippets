"""schema_evolution の使用例: 配置のたびに、表のスキーマを定義へ合わせる。"""
from pyspark.sql import SparkSession

from schema_evolution import SchemaError, apply_schema, check_contract, rename_column

spark = SparkSession.builder.getOrCreate()
TABLE = "dev_sales.silver.orders"
EXPECTED = """
    order_id BIGINT NOT NULL,
    customer_id BIGINT,
    amount DECIMAL(14,0),       -- DECIMAL(12,0) から広げる（安全）
    status STRING,
    ordered_at TIMESTAMP,
    coupon_code STRING          -- 追加する列
"""

# まず、実行される文と止められる変更を確認する
plan = apply_schema(spark, TABLE, EXPECTED, dry_run=True, strict=False)
print(plan["statements"])   # ['ALTER TABLE ... ADD COLUMNS (`coupon_code` string)', "ALTER TABLE ... SET TBLPROPERTIES ('delta.enableTypeWidening' = 'true')", ...]
print(plan["blocked"])      # 列の削除・型の変更などがあれば、理由つきで出る

try:
    apply_schema(spark, TABLE, EXPECTED)  # 危険な変更が含まれていれば、何も実行せずに例外
except SchemaError as error:
    print(error)

# 改名は明示的に行う（差分からは「削除 + 追加」に見えるため）
rename_column(spark, TABLE, "ordered_at", "ordered_at_utc")

# 取り込みの前に、届いたデータが取り決めたスキーマに合っているかを確かめる
incoming = spark.table("dev_sales.bronze.orders")
problems = check_contract(incoming, "order_id STRING, amount STRING, ordered_at STRING")
if problems:
    raise ValueError(f"取り込み元のスキーマが変わっています: {problems}")
