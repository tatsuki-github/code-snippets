"""変更データフィード（Change Data Feed）を使った増分処理（PySpark + Delta Lake）。

上流の表で変わった行だけを読み、下流へ反映する。全件の作り直しをやめて、処理時間と費用を抑えるための部品。
- 進み具合の管理: 「どの版まで処理したか」を管理表に持つ（利用側の名前ごと）
- net_changes: 期間内の変更を、キーごとの最終状態（追加・更新 / 削除）にまとめる
- propagate: まとめた変更を下流の表へ MERGE する（再実行しても結果は変わらない）
- aggregate_deltas / apply_aggregate_deltas: 集計表を、変更分の足し引きだけで更新する（合計・件数）
- 変更データが残っていない（VACUUM 済み・フィードを有効にする前）場合は CdfGapError。その場合は全件を作り直す
足し引きによる集計の更新は、同じ変更を 2 回足すと数字がずれる。Delta の冪等な書き込み（txnAppId / txnVersion）で、
同じ版の範囲を二重に反映しないようにしている。
Databricks（DBR 13 以上）と、ローカルの PySpark 3.5 以上 + delta-spark 3 以上で動く。
"""
from __future__ import annotations

import re
from typing import Callable, Mapping, Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import Window
from pyspark.sql import functions as F

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
_NAME = re.compile(r"^[A-Za-z0-9_.:-]{1,100}$")
CDF_COLS = ("_change_type", "_commit_version", "_commit_timestamp")


class CdfError(ValueError):
    """設定・入力の誤り。"""


class CdfGapError(Exception):
    """必要な版の変更データが残っていない。全件の作り直し（フルリフレッシュ）が必要。"""


def _q(name: str) -> str:
    if not _COL.match(name):
        raise CdfError(f"列名が不正です: {name!r}")
    return f"`{name}`"


def enable_cdf(spark: SparkSession, table: str) -> None:
    """表の変更データフィードを有効にする（有効にした後の版から読める）。"""
    spark.sql(f"ALTER TABLE {table} SET TBLPROPERTIES (delta.enableChangeDataFeed = true)")


def latest_version(spark: SparkSession, table: str) -> int:
    return int(DeltaTable.forName(spark, table).history(1).select("version").collect()[0][0])


def get_checkpoint(spark: SparkSession, state_table: str, consumer: str, source: str) -> int | None:
    """consumer が source を、どの版まで処理したか（未処理なら None）。"""
    if not _NAME.match(consumer):
        raise CdfError(f"consumer の名前が不正です: {consumer!r}")
    if not spark.catalog.tableExists(state_table):
        return None
    rows = spark.table(state_table).filter((F.col("consumer") == consumer) & (F.col("source") == source)).select("version").collect()
    return int(rows[0][0]) if rows else None


def set_checkpoint(spark: SparkSession, state_table: str, consumer: str, source: str, version: int) -> None:
    """処理済みの版を記録する（後戻りはさせない）。"""
    if not _NAME.match(consumer):
        raise CdfError(f"consumer の名前が不正です: {consumer!r}")
    row = spark.createDataFrame([(consumer, source, int(version))], "consumer string, source string, version long").withColumn("updated_at", F.current_timestamp())
    if not spark.catalog.tableExists(state_table):
        row.write.format("delta").saveAsTable(state_table)
        return
    (
        DeltaTable.forName(spark, state_table).alias("t")
        .merge(row.alias("s"), "t.consumer = s.consumer AND t.source = s.source")
        .whenMatchedUpdate(condition="s.version > t.version", set={"version": "s.version", "updated_at": "s.updated_at"})
        .whenNotMatchedInsertAll()
        .execute()
    )


def read_changes(spark: SparkSession, source: str, start_version: int, end_version: int | None = None) -> DataFrame:
    """start_version から end_version（省略時は最新）までの変更を読む。変更データが残っていなければ CdfGapError。"""
    end = latest_version(spark, source) if end_version is None else int(end_version)
    if start_version > end:
        raise CdfError(f"開始の版（{start_version}）が終了の版（{end}）より後です")
    reader = spark.read.option("readChangeFeed", "true").option("startingVersion", int(start_version)).option("endingVersion", end)
    try:
        df = reader.table(source)
        # 変更データが残っているかどうかは、実行するまで分からない。1 行だけ読んで、ここで確かめる
        df.select(F.lit(1)).limit(1).collect()
        return df
    except Exception as error:  # noqa: BLE001
        text = str(error)
        if "DELTA_MISSING_CHANGE_DATA" in text or "change data was not recorded" in text or "DELTA_CHANGE_DATA_FILE_NOT_FOUND" in text or "VersionNotFound" in type(error).__name__ or "DELTA_VERSION_NOT_FOUND" in text:
            raise CdfGapError(f"{source} の版 {start_version}〜{end} の変更データが残っていません（全件を作り直す）: {text[:200]}") from error
        raise


def net_changes(changes: DataFrame, keys: Sequence[str]) -> DataFrame:
    """変更を、キーごとの最終状態にまとめる。列 _op が 'upsert' か 'delete'（_commit_version は最後の変更の版）。

    期間内に追加されて削除された行は 'delete' として残る（下流に行がなければ何も起きない）。
    """
    for k in keys:
        if k not in changes.columns:
            raise CdfError(f"キーの列がありません: {k}")
        _q(k)
    missing = [c for c in CDF_COLS if c not in changes.columns]
    if missing:
        raise CdfError(f"変更データの列がありません（readChangeFeed で読んだ DataFrame を渡す）: {missing}")
    # 同じ版の中では、更新前（preimage）・削除より、更新後（postimage）・追加を後に並べる
    rank = F.when(F.col("_change_type").isin("insert", "update_postimage"), 1).otherwise(0)
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy(F.col("_commit_version").desc(), rank.desc())
    last = changes.filter(F.col("_change_type") != "update_preimage").withColumn("_rn", F.row_number().over(w)).filter("_rn = 1").drop("_rn")
    return last.withColumn("_op", F.when(F.col("_change_type") == "delete", "delete").otherwise("upsert")).drop("_change_type", "_commit_timestamp")


def propagate(
    spark: SparkSession,
    source: str,
    target: str,
    keys: Sequence[str],
    *,
    consumer: str,
    state_table: str,
    transform: Callable[[DataFrame], DataFrame] | None = None,
    first_version: int = 0,
) -> dict[str, int | str]:
    """source で変わった行だけを target へ反映する。

    transform: 下流の形へ直す関数（列の追加・変換。キーの列と _op は残すこと）。
    first_version: 初回に読み始める版（フィードを有効にした版）。それ以前のデータは、先に全件を取り込んでおく。
    戻り値: {'status', 'from', 'to', 'upserted', 'deleted'}。status は 'applied' / 'up_to_date'。
    反映 → 処理済みの版の記録、の順に行う。途中で失敗して再実行しても、同じ変更をもう一度反映するだけで結果は変わらない。
    """
    last = get_checkpoint(spark, state_table, consumer, source)
    start = first_version if last is None else last + 1
    end = latest_version(spark, source)
    if start > end:
        return {"status": "up_to_date", "from": start, "to": end, "upserted": 0, "deleted": 0}
    net = net_changes(read_changes(spark, source, start, end), keys)
    if transform is not None:
        net = transform(net)
        if "_op" not in net.columns or any(k not in net.columns for k in keys):
            raise CdfError("transform の結果に、キーの列と _op を残してください")
    data_cols = [c for c in net.columns if c not in ("_op", "_commit_version")]
    for c in data_cols:
        _q(c)
    if not spark.catalog.tableExists(target):
        net.filter("_op = 'upsert'").select(*data_cols).write.format("delta").saveAsTable(target)
        m = DeltaTable.forName(spark, target).history(1).select("operationMetrics").collect()[0][0] or {}
        result = {"upserted": int(m.get("numOutputRows", 0)), "deleted": 0}
    else:
        table = DeltaTable.forName(spark, target)
        unknown = [c for c in data_cols if c not in table.toDF().columns]
        if unknown:
            raise CdfError(f"表 {target} にない列があります: {unknown}（先に ALTER TABLE で追加するか、transform で外す）")
        compare = [c for c in data_cols if c not in keys]
        changed = " OR ".join(f"NOT (t.{_q(c)} <=> s.{_q(c)})" for c in compare) or "false"
        values = {c: f"s.{_q(c)}" for c in data_cols}
        (
            table.alias("t")
            .merge(net.alias("s"), " AND ".join(f"t.{_q(k)} = s.{_q(k)}" for k in keys))
            .whenMatchedDelete(condition="s._op = 'delete'")
            .whenMatchedUpdate(condition=f"s._op = 'upsert' AND ({changed})", set=values)
            .whenNotMatchedInsert(condition="s._op = 'upsert'", values=values)
            .execute()
        )
        m = table.history(1).select("operationMetrics").collect()[0][0] or {}
        result = {"upserted": int(m.get("numTargetRowsInserted", 0)) + int(m.get("numTargetRowsUpdated", 0)), "deleted": int(m.get("numTargetRowsDeleted", 0))}
    set_checkpoint(spark, state_table, consumer, source, end)
    return {"status": "applied", "from": start, "to": end, **result}


def aggregate_deltas(changes: DataFrame, group_cols: Sequence[str], measures: Mapping[str, str]) -> DataFrame:
    """変更データから、集計の増減を求める。追加・更新後は足し、削除・更新前は引く。

    measures: {出力の列名: 集計する式}。式は行ごとの値（例: {'amount': 'amount', 'orders': '1'}）。合計と件数だけを扱える
    （平均は合計 ÷ 件数で求める。最大・最小・重複を除いた件数は、足し引きでは更新できない）。
    """
    for c in list(group_cols) + list(measures):
        _q(c)
    if not group_cols or not measures:
        raise CdfError("group_cols と measures を指定してください")
    sign = F.when(F.col("_change_type").isin("insert", "update_postimage"), 1).otherwise(-1)
    aggs = [F.sum(F.coalesce(F.expr(e), F.lit(0)) * sign).alias(name) for name, e in measures.items()]
    deltas = changes.groupBy(*group_cols).agg(*aggs)
    nonzero = F.lit(False)
    for name in measures:
        nonzero = nonzero | (F.col(name) != 0)
    return deltas.filter(nonzero)  # 差し引きゼロのグループは書き込まない


def apply_aggregate_deltas(spark: SparkSession, deltas: DataFrame, target: str, group_cols: Sequence[str], measures: Sequence[str], *, consumer: str, version: int) -> None:
    """集計表に増減を足し込む。consumer と version の組で冪等にする（同じ版の範囲を 2 回流しても、1 回だけ反映される）。

    すべての値が 0 になった行は残す（消したい場合は、別に DELETE する）。
    """
    if not _NAME.match(consumer):
        raise CdfError(f"consumer の名前が不正です: {consumer!r}")
    if not spark.catalog.tableExists(target):
        raise CdfError(f"集計表がありません: {target}（先に全件から作る）")
    values = {c: f"s.{_q(c)}" for c in [*group_cols, *measures]}
    spark.conf.set("spark.databricks.delta.write.txnAppId", f"cdf:{consumer}")
    spark.conf.set("spark.databricks.delta.write.txnVersion", str(int(version)))
    try:
        (
            DeltaTable.forName(spark, target).alias("t")
            .merge(deltas.alias("s"), " AND ".join(f"t.{_q(c)} <=> s.{_q(c)}" for c in group_cols))
            .whenMatchedUpdate(set={m: f"coalesce(t.{_q(m)}, 0) + s.{_q(m)}" for m in measures})
            .whenNotMatchedInsert(values=values)
            .execute()
        )
    finally:
        spark.conf.unset("spark.databricks.delta.write.txnAppId")
        spark.conf.unset("spark.databricks.delta.write.txnVersion")


def refresh_aggregate(
    spark: SparkSession,
    source: str,
    target: str,
    group_cols: Sequence[str],
    measures: Mapping[str, str],
    *,
    consumer: str,
    state_table: str,
    first_version: int = 0,
) -> dict[str, int | str]:
    """集計表を、source の変更分だけで更新する。変更データが残っていなければ CdfGapError（呼び出し側で全件から作り直す）。"""
    last = get_checkpoint(spark, state_table, consumer, source)
    start = first_version if last is None else last + 1
    end = latest_version(spark, source)
    if start > end:
        return {"status": "up_to_date", "from": start, "to": end}
    deltas = aggregate_deltas(read_changes(spark, source, start, end), group_cols, measures)
    apply_aggregate_deltas(spark, deltas, target, group_cols, list(measures), consumer=consumer, version=end)
    set_checkpoint(spark, state_table, consumer, source, end)
    return {"status": "applied", "from": start, "to": end}


def full_refresh_aggregate(spark: SparkSession, source: str, target: str, group_cols: Sequence[str], measures: Mapping[str, str], *, consumer: str, state_table: str) -> dict[str, int | str]:
    """集計表を全件から作り直し、処理済みの版を「いま読んだ版」にそろえる（初回と、CdfGapError の後に使う）。"""
    version = latest_version(spark, source)
    snapshot = spark.read.option("versionAsOf", version).table(source)  # 読んだ版を固定する（集計の途中で上流が進んでも、ずれない）
    snapshot.groupBy(*group_cols).agg(*[F.sum(F.coalesce(F.expr(e), F.lit(0))).alias(name) for name, e in measures.items()]).write.format("delta").mode("overwrite").option("overwriteSchema", "true").saveAsTable(target)
    set_checkpoint(spark, state_table, consumer, source, version)
    return {"status": "rebuilt", "from": 0, "to": version}
