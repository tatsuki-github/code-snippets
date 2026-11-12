"""Lakeflow 宣言型パイプライン（旧 Delta Live Tables）の雛形: 取り込み → 検査つきの整形 → 履歴（SCD Type 2）→ 集計。

- orders_bronze: Auto Loader で新しいファイルだけを取り込むストリーミングテーブル
- orders_silver: 型を決め、検査に合格した行だけを通す（不合格の件数はパイプラインのイベントログに残る）
- orders_quarantine: 不合格の行を捨てずに残す
- customers_history: 変更データから SCD Type 2 の履歴を作る（apply_changes）
- daily_sales: 日本時間の日付ごとの集計（マテリアライズドビュー）

パイプラインのソースファイルとして登録する。設定はパイプラインの configuration で渡す:
  pipeline.orders_path / pipeline.customers_path（取り込み元のフォルダー）
build() に dlt モジュールと SparkSession を渡す形にしてあるので、変換の中身はローカルの PySpark でテストできる。
dlt モジュール・Auto Loader・apply_changes そのものは Databricks 上でしか動かない。
"""
from __future__ import annotations

from typing import Any, Callable

from pyspark.sql import DataFrame
from pyspark.sql import functions as F

from dq_checks import Rule, between, expr, in_set, not_null, to_dlt_expectations

ORDER_RULES: list[Rule] = [
    not_null("order_id"),
    not_null("customer_id"),
    between("amount", low=0),
    in_set("status", ["new", "paid", "shipped", "cancelled"]),
    expr("ordered_at_parsed", "ordered_at IS NOT NULL"),
    expr("has_shop", "shop_id IS NOT NULL", severity="warn"),  # 警告: 件数だけ記録して通す
]


def autoloader(spark: Any, path: str, file_format: str = "json", schema_hints: str | None = None) -> DataFrame:
    """Auto Loader のストリーム。パイプライン内ではスキーマの保存先とチェックポイントは自動で管理される。"""
    reader = spark.readStream.format("cloudFiles").option("cloudFiles.format", file_format).option("cloudFiles.inferColumnTypes", "false").option("cloudFiles.schemaEvolutionMode", "rescue")
    if schema_hints:
        reader = reader.option("cloudFiles.schemaHints", schema_hints)
    return reader.load(path)


def with_ingest_columns(df: DataFrame) -> DataFrame:
    return df.select("*", F.current_timestamp().alias("_ingested_at"), F.col("_metadata.file_path").alias("_source_file"))


def shape_orders(df: DataFrame) -> DataFrame:
    """Bronze（すべて文字列）から Silver の型へ。変換できない値は NULL になり、検査で落ちる。"""
    return df.select(
        F.expr("try_cast(order_id AS BIGINT)").alias("order_id"),
        F.expr("try_cast(customer_id AS BIGINT)").alias("customer_id"),
        F.expr("try_cast(shop_id AS BIGINT)").alias("shop_id"),
        F.expr("try_cast(regexp_replace(amount, '[,¥￥]', '') AS DECIMAL(12,0))").alias("amount"),
        F.lower(F.trim(F.col("status"))).alias("status"),
        F.expr("try_cast(ordered_at AS TIMESTAMP)").alias("ordered_at"),
        F.col("_ingested_at"),
        F.col("_source_file"),
    ).withColumn("order_date", F.to_date(F.from_utc_timestamp(F.col("ordered_at"), "Asia/Tokyo")))  # 売上日は日本時間


def daily_sales(orders: DataFrame) -> DataFrame:
    """日・店舗ごとの売上（取り消しを除く）。"""
    return (
        orders.filter("status <> 'cancelled'")
        .groupBy("order_date", "shop_id")
        .agg(F.count(F.lit(1)).alias("orders"), F.sum("amount").alias("amount"), F.countDistinct("customer_id").alias("customers"))
    )


def build(dlt: Any, spark: Any, *, orders_path: str, customers_path: str, read_source: Callable[..., DataFrame] = autoloader) -> None:
    """パイプラインのテーブルを定義する。read_source を差し替えると、ローカルのファイルで試せる。"""
    errors = to_dlt_expectations(ORDER_RULES, severity="error")
    warnings = to_dlt_expectations(ORDER_RULES, severity="warn")
    failed_any = " OR ".join(f"NOT ({c})" for c in errors.values())

    @dlt.table(name="orders_bronze", comment="受注の生データ（取り込んだまま。値は直さない）", table_properties={"quality": "bronze"})
    def orders_bronze():
        return with_ingest_columns(read_source(spark, orders_path, "json"))

    @dlt.table(name="orders_silver", comment="型を決め、検査に合格した受注", table_properties={"quality": "silver"})
    @dlt.expect_all_or_drop(errors)
    @dlt.expect_all(warnings)
    def orders_silver():
        return shape_orders(dlt.read_stream("orders_bronze"))

    @dlt.table(name="orders_quarantine", comment="検査に不合格だった受注（原因の調査用）", table_properties={"quality": "quarantine"})
    def orders_quarantine():
        return shape_orders(dlt.read_stream("orders_bronze")).filter(failed_any)

    @dlt.table(name="customers_bronze", comment="顧客の変更データ（op: I / U / D）", table_properties={"quality": "bronze"})
    def customers_bronze():
        return with_ingest_columns(read_source(spark, customers_path, "json", "updated_at TIMESTAMP"))

    dlt.create_streaming_table(name="customers_history", comment="顧客の履歴（SCD Type 2）", table_properties={"quality": "silver"})
    dlt.apply_changes(
        target="customers_history",
        source="customers_bronze",
        keys=["customer_id"],
        sequence_by=F.col("updated_at"),
        apply_as_deletes=F.expr("op = 'D'"),
        except_column_list=["op", "_ingested_at", "_source_file", "_rescued_data"],
        stored_as_scd_type=2,
    )

    @dlt.table(name="daily_sales", comment="日・店舗ごとの売上（日本時間）", table_properties={"quality": "gold"})
    def daily_sales_table():
        return daily_sales(dlt.read("orders_silver"))


try:  # Databricks のパイプラインの中だけで定義する（ローカルのテストでは dlt がないので何もしない）
    import dlt as _dlt
    from pyspark.sql import SparkSession as _SparkSession

    _spark = _SparkSession.getActiveSession()
    if _spark is not None and _spark.conf.get("pipeline.orders_path", None):
        build(_dlt, _spark, orders_path=_spark.conf.get("pipeline.orders_path"), customers_path=_spark.conf.get("pipeline.customers_path"))
except ImportError:
    pass
