"""lakehouse_job の使い方。

ジョブのタスク（databricks.yml）:
    spark_python_task:
      python_file: ./src/jobs/lakehouse_job.py
      parameters: ["--env", "{{job.parameters.env}}", "--target_date", "{{job.parameters.target_date}}"]

再実行: 失敗した日付を指定して、ジョブをもう一度実行する（--target_date 2026-04-01）。
過去分の取り込み直し（バックフィル）は、日付を 1 日ずつ変えて順に実行する。

ローカルで試す場合（スキーマを作ってから実行する）:
"""
from pyspark.sql import SparkSession

from dbx_config import EnvConfig
from lakehouse_job import run

spark = SparkSession.builder.getOrCreate()
cfg = EnvConfig(env="dev", domain="sales", use_catalog=False)  # ローカルにはカタログがないので 2 階層の表名にする
for layer in ("bronze", "silver", "gold", "ops"):
    spark.sql(f"CREATE SCHEMA IF NOT EXISTS {layer}")
print(run(spark, cfg, "/tmp/landing/orders", "2026-04-01"))  # /tmp/landing/orders/2026-04-01/*.csv を取り込む
