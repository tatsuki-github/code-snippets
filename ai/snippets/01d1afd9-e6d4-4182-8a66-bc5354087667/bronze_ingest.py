"""Bronze 層への取り込み（PySpark + Delta Lake）。

- add_ingest_metadata: 取り込み日時・元ファイル・バッチ ID を付ける（後から「いつ・どのファイルで入ったか」を追える）
- read_files: スキーマを明示してファイルを読み、読めなかった行を _corrupt_record に残す（黙って捨てない）
- ingest_batch: バッチ ID 単位で置き換えるので、同じバッチを再実行しても重複しない
- autoloader_options / read_autoloader / write_bronze_stream: Auto Loader（新しいファイルだけを取り込む）の設定と書き込み
Bronze では値を直さない（型変換・整形・検査は Silver で行う）。
Delta の列名には空白と , ; { } ( ) = を使えないので、スキーマで英数字の列名を付ける（CSV は列の位置で対応づく）。
Databricks（DBR 13 以上）で動く。read_autoloader 以外は、ローカルの PySpark 3.5 以上 + delta-spark でも動く。
"""
from __future__ import annotations

import re
from typing import Any, Mapping, Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F
from pyspark.sql.utils import AnalysisException

INGESTED_AT = "_ingested_at"
SOURCE_FILE = "_source_file"
BATCH_ID = "_batch_id"
CORRUPT = "_corrupt_record"
RESCUED = "_rescued_data"
_BATCH = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$")
_FORMATS = ("json", "csv", "parquet", "avro", "text", "binaryFile", "orc", "xml")
_EVOLUTION = ("addNewColumns", "rescue", "failOnNewColumns", "none")


class IngestError(ValueError):
    """取り込みの設定・入力の誤り。"""


def check_batch_id(batch_id: str) -> str:
    """バッチ ID を検査する（日付・実行 ID など。SQL の条件に入れるので、使える文字を限定する）。"""
    if not isinstance(batch_id, str) or not _BATCH.match(batch_id):
        raise IngestError(f"batch_id が不正です（英数字と _ . : - で 100 文字以内）: {batch_id!r}")
    return batch_id


def add_ingest_metadata(df: DataFrame, batch_id: str, *, ingested_at: Any = None) -> DataFrame:
    """監査用の列 _ingested_at / _source_file / _batch_id を付ける。

    _source_file は、ファイルから読んだ DataFrame なら元ファイルのパス、それ以外（JDBC・API など）は NULL。
    ingested_at を渡すと、その値を使う（再実行で同じ値にしたい場合や、テスト用）。
    """
    check_batch_id(batch_id)
    existing = [c for c in (INGESTED_AT, SOURCE_FILE, BATCH_ID) if c in df.columns]
    if existing:
        raise IngestError(f"監査用の列が既にあります: {existing}")
    try:
        source = df.select(F.col("_metadata.file_path").alias(SOURCE_FILE))  # ファイル由来かどうかを解析だけで確かめる
        source.schema  # noqa: B018
        file_col = F.col("_metadata.file_path")
    except AnalysisException:
        file_col = F.lit(None).cast("string")
    at = F.current_timestamp() if ingested_at is None else F.lit(ingested_at).cast("timestamp")
    return df.select("*", at.alias(INGESTED_AT), file_col.alias(SOURCE_FILE), F.lit(batch_id).alias(BATCH_ID))


def read_files(spark: SparkSession, path: str, file_format: str, schema: str, *, options: Mapping[str, str] | None = None) -> DataFrame:
    """スキーマ（DDL 文字列）を明示してファイルを読む。CSV / JSON で解釈できなかった行は _corrupt_record に元の文字列を残す。

    スキーマを推測させない（ファイルによって型が変わり、ある日だけ失敗する原因になる）。
    """
    if file_format not in _FORMATS:
        raise IngestError(f"未対応の形式です: {file_format!r}（{' / '.join(_FORMATS)}）")
    if not schema.strip():
        raise IngestError("schema を指定してください（例: 'id BIGINT, name STRING'）")
    reader = spark.read.format(file_format)
    opts = dict(options or {})
    if file_format in ("json", "csv"):
        if CORRUPT not in schema:
            schema = f"{schema}, {CORRUPT} STRING"
        opts = {"mode": "PERMISSIVE", "columnNameOfCorruptRecord": CORRUPT, **opts}
        if file_format == "csv":
            opts = {"header": "true", "multiLine": "true", "escape": '"', **opts}
    return reader.schema(schema).options(**opts).load(path)


def ingest_batch(spark: SparkSession, df: DataFrame, target: str, batch_id: str, *, partition_by: Sequence[str] = (), ingested_at: Any = None) -> dict[str, Any]:
    """1 回分のデータを Bronze の表へ書く。同じ batch_id の行を置き換えるので、再実行しても重複しない。

    表がなければ作る。列が増えた場合は表に追加する（mergeSchema）。
    戻り値: {'batch_id', 'rows'}。
    """
    out = df if BATCH_ID in df.columns else add_ingest_metadata(df, batch_id, ingested_at=ingested_at)
    check_batch_id(batch_id)
    writer = out.write.format("delta").option("mergeSchema", "true")
    if spark.catalog.tableExists(target):
        writer = writer.mode("overwrite").option("replaceWhere", f"{BATCH_ID} = '{batch_id}'")
    else:
        writer = writer.mode("errorifexists")
        if partition_by:
            writer = writer.partitionBy(*partition_by)
    writer.saveAsTable(target)
    metrics = DeltaTable.forName(spark, target).history(1).select("operationMetrics").collect()[0][0] or {}
    return {"batch_id": batch_id, "rows": int(metrics.get("numOutputRows", 0))}


def autoloader_options(
    file_format: str,
    schema_location: str,
    *,
    schema_hints: str | None = None,
    evolution_mode: str = "addNewColumns",
    infer_column_types: bool = False,
    max_files_per_trigger: int | None = None,
    extra: Mapping[str, str] | None = None,
) -> dict[str, str]:
    """Auto Loader（cloudFiles）の設定を作る。

    schema_location: 推測したスキーマの保存先（チェックポイントと同じ場所でよい。表ごとに分ける）。
    schema_hints: 型を固定したい列（例: 'amount DECIMAL(12,0), ordered_at TIMESTAMP'）。
    evolution_mode: 新しい列が現れたとき。addNewColumns（列を追加して再起動）/ rescue（_rescued_data に退避）/
      failOnNewColumns（失敗）/ none（無視）。
    infer_column_types: False なら CSV / JSON の列はすべて文字列（Bronze の既定。型は Silver で決める）。
    型が合わない値・未知の列は _rescued_data に入る（rescue / addNewColumns のとき）。
    """
    if file_format not in _FORMATS:
        raise IngestError(f"未対応の形式です: {file_format!r}")
    if not schema_location.strip():
        raise IngestError("schema_location を指定してください")
    if evolution_mode not in _EVOLUTION:
        raise IngestError(f"evolution_mode が不正です: {evolution_mode!r}（{' / '.join(_EVOLUTION)}）")
    if max_files_per_trigger is not None and (not isinstance(max_files_per_trigger, int) or max_files_per_trigger < 1):
        raise IngestError("max_files_per_trigger は 1 以上の整数にしてください")
    options = {
        "cloudFiles.format": file_format,
        "cloudFiles.schemaLocation": schema_location,
        "cloudFiles.schemaEvolutionMode": evolution_mode,
        "cloudFiles.inferColumnTypes": "true" if infer_column_types else "false",
    }
    if evolution_mode != "none":
        options["rescuedDataColumn"] = RESCUED
    if schema_hints:
        options["cloudFiles.schemaHints"] = schema_hints
    if max_files_per_trigger is not None:
        options["cloudFiles.maxFilesPerTrigger"] = str(max_files_per_trigger)
    if file_format == "csv":
        options.update({"header": "true", "multiLine": "true", "escape": '"'})
    for key, value in (extra or {}).items():
        if key in ("cloudFiles.format", "cloudFiles.schemaLocation"):
            raise IngestError(f"{key} は引数で指定してください")
        options[key] = str(value)
    return options


def read_autoloader(spark: SparkSession, path: str, options: Mapping[str, str]) -> DataFrame:
    """Auto Loader でファイルを読むストリーム（Databricks 上だけで動く）。"""
    return spark.readStream.format("cloudFiles").options(**options).load(path)


def write_bronze_stream(df: DataFrame, target: str, checkpoint: str, *, batch_id: str, partition_by: Sequence[str] = (), available_now: bool = True):
    """ストリームを Bronze の表へ追記する。チェックポイントが処理済みのファイルを覚えるので、再実行しても重複しない。

    available_now=True: たまっている分を処理して終了する（スケジュール実行向け。常時起動より安い）。
    戻り値は StreamingQuery。ジョブでは query.awaitTermination() で終了を待つ。
    チェックポイントは表ごとに 1 つ。場所を変える・消すと、すべてのファイルを取り込み直す。
    """
    if not df.isStreaming:
        raise IngestError("ストリーミングの DataFrame を渡してください（一括の場合は ingest_batch）")
    if not checkpoint.strip():
        raise IngestError("checkpoint を指定してください")
    out = df if BATCH_ID in df.columns else add_ingest_metadata(df, batch_id)
    writer = out.writeStream.format("delta").option("checkpointLocation", checkpoint).option("mergeSchema", "true").outputMode("append")
    if partition_by:
        writer = writer.partitionBy(*partition_by)
    writer = writer.trigger(availableNow=True) if available_now else writer.trigger(processingTime="1 minute")
    return writer.toTable(target)
