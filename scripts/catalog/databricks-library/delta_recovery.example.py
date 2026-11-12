"""delta_recovery の使用例。"""
from pyspark.sql import SparkSession

from delta_recovery import clone_for_test, diff_versions, history_summary, restore_table, rollback_on_failure

spark = SparkSession.builder.getOrCreate()
SILVER, GOLD = "prod_sales.silver.orders", "prod_sales.gold.daily_sales"

# 1) 複数の表を「全部成功か、全部元どおりか」にする
with rollback_on_failure(spark, [SILVER, GOLD]):
    spark.sql(f"UPDATE {SILVER} SET status = 'shipped' WHERE order_date = '2026-04-01' AND status = 'paid'")
    spark.sql(f"INSERT OVERWRITE {GOLD} SELECT order_date, shop, count(*), sum(amount) FROM {SILVER} GROUP BY order_date, shop")
    # ここで例外が起きると、SILVER も GOLD も始める前の版に戻る

# 2) 誤った更新の調査と巻き戻し
for h in history_summary(spark, SILVER, limit=5):
    print(h["version"], h["timestamp"], h["operation"], h["rows_updated"], h["rows_deleted"])
changes = diff_versions(spark, SILVER, from_version=41, to_version=42, keys=["order_id"])
changes.groupBy("_change").count().show()          # 追加・削除・変更の件数
print(restore_table(spark, SILVER, 41, dry_run=True))  # 戻した場合の件数を先に確認する
restore_table(spark, SILVER, 41)

# 3) 本番のデータで検証する（データはコピーしない）
clone_for_test(spark, SILVER, "dev_sales.sandbox.orders_clone", replace=True)
