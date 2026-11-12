"""dbx_config の使用例（ノートブック / Python タスクの先頭）。"""
import sys

from dbx_config import get_date_param, load_env_config

# ノートブックでは dbutils=dbutils を渡す。Python ホイール / スクリプトのタスクでは argv を渡す
# ジョブの定義例: parameters: ["--env", "prod", "--target_date", "{{job.start_time.iso_date}}"]
cfg = load_env_config(argv=sys.argv[1:] or ["--env", "dev"], domain="sales")
target_date = get_date_param("target_date", "2026-04-01", argv=sys.argv[1:])

orders_bronze = cfg.table("bronze", "orders")  # `dev_sales`.`bronze`.`orders`
orders_silver = cfg.table("silver", "orders")
print(orders_bronze, orders_silver, target_date)

# 表名は検査済みなので f-string に入れてよい。値（日付など）は必ずパラメーターで渡す
# spark.sql(f"SELECT * FROM {orders_silver} WHERE order_date = :d", args={"d": target_date})
