"""Delta Lake への増分反映（PySpark）: 重複の除去、MERGE による upsert（削除つき）、SCD Type 2 の履歴管理。

- upsert: キーで一致する行は「値が変わったときだけ」更新し、なければ追加、削除の印がある行は削除する
- scd2_merge: 変更のたびに古い版を閉じ（valid_to / is_current）、新しい版を追加する。再実行しても結果は変わらない
- どちらも、キーが NULL の行・キーが重複した入力を先に検出する（MERGE が黙って行を増やすのを防ぐ）
Databricks（DBR 13 以上）と、ローカルの PySpark 3.5 以上 + delta-spark で動く。
同じ表へ同時に書き込むジョブは 1 つにする（複数から書く場合は、失敗時の再試行を呼び出し側で行う）。
"""
from __future__ import annotations

import re
from typing import Any, Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import Window
from pyspark.sql import functions as F

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
SCD_COLS = ("valid_from", "valid_to", "is_current", "row_hash")


class MergeError(ValueError):
    """入力か対象の表が、安全に反映できる状態ではない。"""


def _q(name: str) -> str:
    if not _COL.match(name):
        raise MergeError(f"列名が不正です: {name!r}")
    return f"`{name}`"


def _check_columns(df: DataFrame, cols: Sequence[str], what: str) -> None:
    if not cols:
        raise MergeError(f"{what}が空です")
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise MergeError(f"{what}の列が入力にありません: {missing}")
    for c in cols:
        _q(c)


def dedupe_latest(df: DataFrame, keys: Sequence[str], order_by: Sequence[str] | str, *, descending: bool = True) -> DataFrame:
    """キーごとに、order_by が最も新しい 1 行だけを残す（同じ順位の行は、全列の値で決めて結果を安定させる）。"""
    order = [order_by] if isinstance(order_by, str) else list(order_by)
    _check_columns(df, keys, "キー")
    _check_columns(df, order, "並び順")
    direction = (lambda c: F.col(c).desc_nulls_last()) if descending else (lambda c: F.col(c).asc_nulls_last())
    tie_break = [F.col(f"`{c}`").asc_nulls_last() for c in sorted(df.columns) if c not in keys and c not in order and df.schema[c].dataType.typeName() not in ("map", "variant")]
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy(*[direction(c) for c in order], *tie_break)
    return df.withColumn("_rn", F.row_number().over(w)).filter(F.col("_rn") == 1).drop("_rn")


def check_keys(df: DataFrame, keys: Sequence[str]) -> None:
    """キーに NULL がなく、重複もないことを確かめる（1 回の集計）。問題があれば MergeError。"""
    _check_columns(df, keys, "キー")
    null_key = F.lit(False)
    for k in keys:
        null_key = null_key | F.col(k).isNull()
    row = df.agg(F.count(F.lit(1)).alias("n"), F.sum(null_key.cast("long")).alias("nulls"), F.countDistinct(*[F.col(k) for k in keys]).alias("distinct")).collect()[0]
    nulls = int(row["nulls"] or 0)
    if nulls:
        raise MergeError(f"キー {list(keys)} が NULL の行が {nulls} 件あります（NULL は一致しないため、実行のたびに行が増える）")
    if int(row["distinct"]) != int(row["n"]):
        raise MergeError(f"キー {list(keys)} が重複しています（{int(row['n']) - int(row['distinct'])} 件）。order_by を指定して最新の 1 行にするか、入力を確認する")


def _last_metrics(spark: SparkSession, target: str) -> dict[str, int]:
    metrics = DeltaTable.forName(spark, target).history(1).select("operationMetrics").collect()[0][0] or {}
    return {k: int(v) for k, v in metrics.items() if str(v).lstrip("-").isdigit()}


def upsert(
    spark: SparkSession,
    source: DataFrame,
    target: str,
    keys: Sequence[str],
    *,
    order_by: Sequence[str] | str | None = None,
    delete_when: str | None = None,
    drop_cols: Sequence[str] = (),
    ignore_changes_in: Sequence[str] = (),
    create_if_missing: bool = True,
    partition_by: Sequence[str] = (),
) -> dict[str, int]:
    """source を target（Delta の表名）へ反映する。

    order_by: 同じキーが複数ある入力（変更履歴など）から、最新の 1 行を選ぶ列。省略時は重複を許さない。
    delete_when: 削除を表す条件（入力側の列で書く。例: "op = 'D'"）。一致する行があれば削除し、なければ何もしない。
    drop_cols: 表には保存しない入力の列（op など）。
    ignore_changes_in: 変更の判定に使わない列（取り込み日時など）。これらだけが違う場合は更新しない。
    戻り値: {'inserted', 'updated', 'deleted'}（Delta の履歴から取得）。
    """
    _check_columns(source, keys, "キー")
    src = dedupe_latest(source, keys, order_by) if order_by else source
    check_keys(src, keys)
    data_cols = [c for c in src.columns if c not in set(drop_cols)]
    for c in data_cols:
        _q(c)
    if delete_when is not None and not delete_when.strip():
        raise MergeError("delete_when が空です")
    deleted = F.coalesce(F.expr(delete_when).cast("boolean"), F.lit(False)) if delete_when else F.lit(False)
    src = src.withColumn("_is_delete", deleted)

    if not spark.catalog.tableExists(target):
        if not create_if_missing:
            raise MergeError(f"表がありません: {target}")
        writer = src.filter(~F.col("_is_delete")).select(*data_cols).write.format("delta")
        if partition_by:
            writer = writer.partitionBy(*partition_by)
        writer.saveAsTable(target)
        return {"inserted": _last_metrics(spark, target).get("numOutputRows", 0), "updated": 0, "deleted": 0}

    table = DeltaTable.forName(spark, target)
    target_cols = table.toDF().columns
    unknown = [c for c in data_cols if c not in target_cols]
    if unknown:
        raise MergeError(f"表 {target} にない列が入力にあります: {unknown}（先に ALTER TABLE ... ADD COLUMNS で追加するか、drop_cols に入れる）")
    compare = [c for c in data_cols if c not in keys and c not in set(ignore_changes_in)]
    changed = " OR ".join(f"NOT (t.{_q(c)} <=> s.{_q(c)})" for c in compare) or "false"
    assignments = {c: f"s.{_q(c)}" for c in data_cols}
    (
        table.alias("t")
        .merge(src.alias("s"), " AND ".join(f"t.{_q(k)} = s.{_q(k)}" for k in keys))
        .whenMatchedDelete(condition="s._is_delete")
        .whenMatchedUpdate(condition=f"NOT s._is_delete AND ({changed})", set=assignments)
        .whenNotMatchedInsert(condition="NOT s._is_delete", values=assignments)
        .execute()
    )
    m = _last_metrics(spark, target)
    return {"inserted": m.get("numTargetRowsInserted", 0), "updated": m.get("numTargetRowsUpdated", 0), "deleted": m.get("numTargetRowsDeleted", 0)}


def scd2_merge(
    spark: SparkSession,
    source: DataFrame,
    target: str,
    keys: Sequence[str],
    *,
    effective_col: str,
    tracked_cols: Sequence[str] | None = None,
    snapshot: bool = False,
    as_of: Any = None,
) -> dict[str, int]:
    """SCD Type 2: 属性が変わったら、現在の版を閉じて新しい版を追加する。

    表の列: 入力の列（effective_col を除く）+ valid_from / valid_to（開いている版は NULL）/ is_current / row_hash。
    effective_col: その行が有効になった日時（timestamp か date）。同じキーが複数あれば最新の 1 行だけを使う
      （1 回の実行で反映できるのは、キーごとに 1 つの変更。途中の変更も残す場合は、日時の順に分けて実行する）。
    tracked_cols: 変更とみなす列。省略時はキーと effective_col を除く全列。
    snapshot=True: 入力を「その時点の全件」とみなし、入力にないキーの現在の版を as_of で閉じる（削除の反映）。
    現在の版より古い日時の変更（遅れて届いたデータ）は反映せず、skipped_stale に数える。
    戻り値: {'inserted_new', 'changed', 'closed_missing', 'skipped_stale', 'unchanged'}。
    """
    _check_columns(source, keys, "キー")
    _check_columns(source, [effective_col], "有効日時")
    reserved = [c for c in source.columns if c in SCD_COLS or c.startswith("_mk_")]
    if reserved:
        raise MergeError(f"入力に予約された列名があります: {reserved}")
    if snapshot and as_of is None:
        raise MergeError("snapshot=True のときは as_of（閉じる日時）を指定してください")
    attrs = [c for c in source.columns if c not in keys and c != effective_col]
    tracked = list(tracked_cols) if tracked_cols is not None else attrs
    _check_columns(source, tracked, "変更を追う列") if tracked else None
    if set(tracked) & (set(keys) | {effective_col}):
        raise MergeError("tracked_cols にキーや有効日時の列は入れられません")
    for c in attrs:
        _q(c)

    src = dedupe_latest(source, keys, effective_col)
    check_keys(src, keys)
    if src.filter(F.col(effective_col).isNull()).limit(1).count():
        raise MergeError(f"{effective_col} が NULL の行があります")
    # NULL と空文字、列の入れ替わりを区別できるよう、列名つきの JSON にしてからハッシュにする
    row_hash = F.sha2(F.to_json(F.struct(*[F.col(c).cast("string").alias(c) for c in tracked])), 256) if tracked else F.lit("")
    src = src.select(*[F.col(c) for c in keys + attrs], F.col(effective_col).cast("timestamp").alias("valid_from"), row_hash.alias("row_hash"))
    business = keys + attrs
    new_version = [*business, "valid_from", F.lit(None).cast("timestamp").alias("valid_to"), F.lit(True).alias("is_current"), "row_hash"]

    if not spark.catalog.tableExists(target):
        src.select(*new_version).write.format("delta").saveAsTable(target)
        n = _last_metrics(spark, target).get("numOutputRows", 0)
        return {"inserted_new": n, "changed": 0, "closed_missing": 0, "skipped_stale": 0, "unchanged": 0}

    table = DeltaTable.forName(spark, target)
    expected = set(business) | set(SCD_COLS)
    actual = set(table.toDF().columns)
    if expected != actual:
        raise MergeError(f"表 {target} の列が入力と合いません（表だけ: {sorted(actual - expected)} / 入力だけ: {sorted(expected - actual)}）")

    current = table.toDF().filter("is_current").select(*[F.col(k).alias(f"_cur_{k}") for k in keys], F.col("valid_from").alias("_cur_from"), F.col("row_hash").alias("_cur_hash"))
    joined = src.join(current, [F.col(k) == F.col(f"_cur_{k}") for k in keys], "left")
    action = (
        F.when(F.col("_cur_hash").isNull(), "new")
        .when(F.col("row_hash") == F.col("_cur_hash"), "unchanged")
        .when(F.col("valid_from") > F.col("_cur_from"), "changed")
        .otherwise("stale")
    )
    classified = joined.withColumn("_action", action)
    counts = {r["_action"]: int(r["count"]) for r in classified.groupBy("_action").count().collect()}

    merge_keys = [F.col(k).alias(f"_mk_{k}") for k in keys]
    null_keys = [F.lit(None).cast(src.schema[k].dataType).alias(f"_mk_{k}") for k in keys]
    payload = [*[F.col(c) for c in business], F.col("valid_from"), F.col("row_hash")]
    closes = classified.filter("_action = 'changed'").select(*merge_keys, *payload)  # 現在の版を閉じる行
    inserts = classified.filter("_action IN ('new', 'changed')").select(*null_keys, *payload)  # 新しい版（一致させずに追加）
    staged = closes.unionByName(inserts)
    closed_missing = 0
    if snapshot:
        missing = table.toDF().filter("is_current").join(src.select(*keys), list(keys), "left_anti")
        closed_missing = missing.count()
        staged = staged.unionByName(missing.select(*merge_keys, *[F.col(c) for c in business], F.lit(as_of).cast("timestamp").alias("valid_from"), F.col("row_hash")))
        if missing.filter(F.col("valid_from") >= F.lit(as_of).cast("timestamp")).limit(1).count():
            raise MergeError("as_of が、閉じる対象の版の valid_from 以前です")

    insert_values = {c: f"s.{_q(c)}" for c in business}
    insert_values.update({"valid_from": "s.valid_from", "valid_to": "CAST(NULL AS TIMESTAMP)", "is_current": "true", "row_hash": "s.row_hash"})
    (
        table.alias("t")
        .merge(staged.alias("s"), " AND ".join(f"t.{_q(k)} = s.{_q('_mk_' + k)}" for k in keys) + " AND t.is_current")
        .whenMatchedUpdate(set={"valid_to": "s.valid_from", "is_current": "false"})
        .whenNotMatchedInsert(values=insert_values)
        .execute()
    )
    return {"inserted_new": counts.get("new", 0), "changed": counts.get("changed", 0), "closed_missing": closed_missing, "skipped_stale": counts.get("stale", 0), "unchanged": counts.get("unchanged", 0)}


def scd2_as_of(df: DataFrame, at: Any) -> DataFrame:
    """SCD2 の表から、指定した日時に有効だった版を取り出す（valid_from <= at < valid_to）。"""
    ts = F.lit(at).cast("timestamp")
    return df.filter((F.col("valid_from") <= ts) & (F.col("valid_to").isNull() | (F.col("valid_to") > ts)))
