"""メダリオン構成（Bronze → Silver → Gold）の日次ジョブの雛形（PySpark + Delta Lake）。

1 日分の受注ファイルを取り込み、整形・検査して Silver へ反映し、Gold の日次集計を作り直す。
- どの段も「同じ日付で再実行しても結果が変わらない」ように作ってある（バッチ ID での置き換え・MERGE・日付単位の上書き）
- 検査に不合格の行は隔離の表へ残し、割合がしきい値を超えたら Silver / Gold を更新せずに失敗させる
- 表名は環境（dev / stg / prod）から組み立てる。処理対象日はパラメーターで受け取る
bronze_ingest / spark_clean / dq_checks / delta_merge / dbx_config を組み合わせた例。列と検査の内容を案件に合わせて書き換える。
Databricks のジョブ（Python スクリプトのタスク）として実行する。ローカルの PySpark + delta-spark でもそのまま動く。
"""
from __future__ import annotations

import sys
from typing import Any, Sequence

from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F

from bronze_ingest import ingest_batch, read_files
from dbx_config import EnvConfig, get_date_param, load_env_config
from delta_merge import upsert
from dq_checks import DataQualityError, apply_rules, between, enforce, in_set, not_null, split, summarize, unique
from spark_clean import safe_cast, to_jst_date, trim_strings

# CSV は列の位置でスキーマに対応づける（見出しの「Order ID」などは使わない）。
# Delta の列名には空白や記号を使えないので、取り込みの時点で英数字の名前を付ける。値は文字列のまま。
BRONZE_SCHEMA = "order_id STRING, customer_id STRING, shop STRING, amount STRING, status STRING, ordered_at STRING"
RULES = [
    not_null("order_id"),
    unique(["order_id"]),
    not_null("customer_id"),
    between("amount", low=0),
    in_set("status", ["new", "paid", "shipped", "cancelled"]),
    not_null("ordered_at"),
]
AUDIT_COLS = ["_ingested_at", "_source_file", "_batch_id"]


def run_bronze(spark: SparkSession, cfg: EnvConfig, landing: str, target_date: str) -> dict[str, Any]:
    """その日のフォルダーを読み、バッチ ID = 日付で Bronze に入れる。"""
    df = read_files(spark, f"{landing.rstrip('/')}/{target_date}/", "csv", BRONZE_SCHEMA)
    return ingest_batch(spark, df, cfg.table("bronze", "orders"), target_date)


def to_silver(bronze: DataFrame) -> DataFrame:
    """整形と型変換。変換できなかった値は NULL になり、検査（not_null など）で不合格になる。"""
    return (
        bronze.drop("_corrupt_record")
        .transform(trim_strings)
        .withColumn("status", F.lower(F.col("status")))
        .transform(lambda df: safe_cast(df, {"order_id": "bigint", "customer_id": "bigint", "amount": "decimal(12,0)", "ordered_at": "timestamp"}))
        .transform(lambda df: to_jst_date(df, "ordered_at", "order_date"))
    )


def run_silver(spark: SparkSession, cfg: EnvConfig, target_date: str, *, max_error_ratio: float = 0.05) -> dict[str, Any]:
    """Bronze のその日の分を検査して Silver へ反映する。不合格の行は隔離の表へ。"""
    bronze = spark.table(cfg.table("bronze", "orders")).filter(F.col("_batch_id") == target_date)
    checked = apply_rules(to_silver(bronze), RULES)
    summary = summarize(checked, RULES)
    valid, quarantine = split(checked)
    # 隔離の表も、その日の分を置き換える（再実行で重複させない）
    quarantine_table = cfg.table("ops", "orders_quarantine")
    writer = quarantine.write.format("delta").option("mergeSchema", "true")
    if spark.catalog.tableExists(quarantine_table):
        writer.mode("overwrite").option("replaceWhere", f"_batch_id = '{target_date}'").saveAsTable(quarantine_table)
    else:
        writer.saveAsTable(quarantine_table)
    enforce(summary, max_error_ratio=max_error_ratio)  # 超えたら、ここで失敗して Silver を更新しない
    metrics = upsert(
        spark,
        valid.drop("_dq_warnings", "_cast_errors"),
        cfg.table("silver", "orders"),
        keys=["order_id"],
        order_by=["ordered_at", "_ingested_at"],
        ignore_changes_in=AUDIT_COLS,
        partition_by=["order_date"],
    )
    return {"summary": summary, "quarantined": sum(1 for _ in quarantine.select("order_id").toLocalIterator()), **metrics}


def run_gold(spark: SparkSession, cfg: EnvConfig, target_date: str) -> dict[str, Any]:
    """その日の集計を作り直す（日付単位で上書きするので、Silver が後から直っても再実行で追随する）。"""
    orders = spark.table(cfg.table("silver", "orders")).filter(F.col("order_date") == F.lit(target_date).cast("date")).filter("status <> 'cancelled'")
    daily = orders.groupBy("order_date", "shop").agg(F.count(F.lit(1)).alias("orders"), F.sum("amount").alias("amount"), F.countDistinct("customer_id").alias("customers"))
    target = cfg.table("gold", "daily_sales")
    writer = daily.write.format("delta")
    if spark.catalog.tableExists(target):
        writer.mode("overwrite").option("replaceWhere", f"order_date = DATE'{target_date}'").saveAsTable(target)
    else:
        writer.partitionBy("order_date").saveAsTable(target)
    return {"rows": spark.table(target).filter(F.col("order_date") == F.lit(target_date).cast("date")).count()}


def run(spark: SparkSession, cfg: EnvConfig, landing: str, target_date: str, *, max_error_ratio: float = 0.05) -> dict[str, Any]:
    """3 つの段を順に実行する。途中で失敗したら、原因を直して同じ日付で再実行すればよい。"""
    result: dict[str, Any] = {"target_date": target_date}
    result["bronze"] = run_bronze(spark, cfg, landing, target_date)
    result["silver"] = run_silver(spark, cfg, target_date, max_error_ratio=max_error_ratio)
    result["gold"] = run_gold(spark, cfg, target_date)
    return result


def main(argv: Sequence[str]) -> None:
    spark = SparkSession.builder.getOrCreate()
    cfg = load_env_config(argv=argv, domain="sales")
    target_date = get_date_param("target_date", argv=argv)
    landing = f"/Volumes/{cfg.catalog_name}/landing/files/orders"
    try:
        print(run(spark, cfg, landing, target_date))
    except DataQualityError as error:
        print(error.summary)  # ジョブの出力に検査の結果を残してから失敗させる
        raise


if __name__ == "__main__":
    main(sys.argv[1:])
