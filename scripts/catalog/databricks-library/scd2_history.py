"""SCD Type 2 の履歴を、変更イベントから組み立て直す（PySpark + Delta Lake）。遅れて届いた変更・訂正・削除に対応する。

delta_merge.scd2_merge は「最新の 1 件を現在の版に足す」だけなので、次の場合は履歴が正しくならない:
- 1 回の入力に、同じキーの変更が複数ある（途中の版も残したい）
- 過去の日時の変更が後から届く（履歴の途中に版を差し込む）
- 過去の版の内容を訂正する（同じ有効日時で値を直す）
- 削除と再登録（期間に空きができる）
この部品は、変更のあったキーについて「既存の版 + 新しいイベント」から期間を計算し直し、1 回の MERGE で置き換える。
表の列は scd2_merge と同じ（業務の列 + valid_from / valid_to / is_current / row_hash）なので、同じ表に使える。
同じイベントを再度流しても結果は変わらない。同じ表へ同時に書き込むジョブは 1 つにする。
"""
from __future__ import annotations

import re
from typing import Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import Window
from pyspark.sql import functions as F

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
SCD_COLS = ("valid_from", "valid_to", "is_current", "row_hash")
_TOMBSTONE = "__deleted__"


class HistoryError(ValueError):
    """入力か対象の表が、履歴を安全に組み立てられる状態ではない。"""


def _q(name: str) -> str:
    if not _COL.match(name):
        raise HistoryError(f"列名が不正です: {name!r}")
    return f"`{name}`"


def _hash(cols: Sequence[str]):
    # NULL と空文字、列の入れ替わりを区別できるよう、列名つきの JSON にしてからハッシュにする（scd2_merge と同じ式）
    return F.sha2(F.to_json(F.struct(*[F.col(c).cast("string").alias(c) for c in cols])), 256) if cols else F.lit("")


def build_versions(events: DataFrame, keys: Sequence[str]) -> DataFrame:
    """イベント（keys + 属性 + _eff + _deleted + row_hash）から、版（valid_from / valid_to / is_current）を作る。

    - 同じ内容が続くイベントは、最初の 1 つにまとめる（値が変わっていないのに版を増やさない）
    - 削除のイベントは版を作らず、直前の版をその日時で閉じる
    """
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy(F.col("_eff"))
    state = F.when(F.col("_deleted"), F.lit(_TOMBSTONE)).otherwise(F.col("row_hash"))
    marked = events.withColumn("_state", state).withColumn("_prev", F.lag("_state").over(w))
    # 直前と同じ状態のイベント、最初が削除のイベント（消すものがない）は捨てる
    kept = marked.filter(F.col("_prev").isNull() & ~F.col("_deleted") | (F.col("_prev").isNotNull() & (F.col("_prev") != F.col("_state"))))
    versions = kept.withColumn("valid_to", F.lead("_eff").over(w)).filter(~F.col("_deleted"))
    return versions.withColumn("valid_from", F.col("_eff")).withColumn("is_current", F.col("valid_to").isNull()).drop("_eff", "_deleted", "_state", "_prev")


def apply_events(
    spark: SparkSession,
    events: DataFrame,
    target: str,
    keys: Sequence[str],
    *,
    effective_col: str,
    tracked_cols: Sequence[str] | None = None,
    delete_when: str | None = None,
    sequence_col: str | None = None,
    drop_cols: Sequence[str] = (),
) -> dict[str, int]:
    """変更イベントを SCD Type 2 の表へ反映する（履歴の途中への差し込み・訂正・削除つき）。

    events: キー・属性・有効日時（effective_col）を持つ行。同じキーが何件あってもよく、順序も問わない。
    delete_when: 削除を表す条件（例: "op = 'D'"）。その日時で版を閉じ、次の登録まで期間を空ける。
    sequence_col: 同じキー・同じ有効日時のイベントが複数あるとき、この列が最大のものを採用する（省略時は例外）。
    drop_cols: 表には保存しない入力の列（op・連番など）。
    既存の版と同じ有効日時のイベントは、その版の訂正として扱う（新しい内容で置き換える）。
    戻り値: {'keys', 'inserted', 'updated', 'deleted'}（keys は変更のあったキーの数、残りは版の行数）。
    """
    for name, cols in (("キー", list(keys)), ("有効日時", [effective_col])):
        if not cols or any(c not in events.columns for c in cols):
            raise HistoryError(f"{name}の列が入力にありません: {cols}")
    for c in keys:
        _q(c)
    control = {effective_col, *drop_cols, *([sequence_col] if sequence_col else [])}
    missing = [c for c in control if c not in events.columns]
    if missing:
        raise HistoryError(f"入力にない列が指定されています: {missing}")
    reserved = [c for c in events.columns if c in SCD_COLS or c.startswith("_")]
    if reserved:
        raise HistoryError(f"入力に予約された列名があります（valid_from など、または _ で始まる名前）: {reserved}")
    attrs = [c for c in events.columns if c not in keys and c not in control]
    for c in attrs:
        _q(c)
    tracked = list(tracked_cols) if tracked_cols is not None else attrs
    if any(c not in attrs for c in tracked):
        raise HistoryError(f"tracked_cols は属性の列から選んでください: {[c for c in tracked if c not in attrs]}")
    business = list(keys) + attrs

    deleted = F.coalesce(F.expr(delete_when).cast("boolean"), F.lit(False)) if delete_when else F.lit(False)
    ev = events.select(*[F.col(c) for c in business], F.col(effective_col).cast("timestamp").alias("_eff"), deleted.alias("_deleted"), (F.col(sequence_col) if sequence_col else F.lit(0)).alias("_seq"))
    null_key = F.lit(False)
    for k in keys:
        null_key = null_key | F.col(k).isNull()
    bad = ev.agg(F.sum(null_key.cast("long")).alias("null_keys"), F.sum(F.col("_eff").isNull().cast("long")).alias("null_eff")).collect()[0]
    if bad["null_keys"]:
        raise HistoryError(f"キー {list(keys)} が NULL のイベントが {bad['null_keys']} 件あります")
    if bad["null_eff"]:
        raise HistoryError(f"{effective_col} が NULL（または日時として読めない）のイベントが {bad['null_eff']} 件あります")
    same_time = Window.partitionBy(*[F.col(k) for k in keys], F.col("_eff"))
    if sequence_col:
        ev = ev.withColumn("_rn", F.row_number().over(same_time.orderBy(F.col("_seq").desc_nulls_last()))).filter("_rn = 1").drop("_rn")
    elif ev.groupBy(*keys, "_eff").count().filter("count > 1").limit(1).count():
        raise HistoryError("同じキー・同じ有効日時のイベントが複数あります。sequence_col を指定して、どれを採用するか決めてください")
    ev = ev.withColumn("row_hash", _hash(tracked)).drop("_seq").withColumn("_new", F.lit(1))

    if not spark.catalog.tableExists(target):
        versions = build_versions(ev.drop("_new"), keys)
        versions.select(*business, "valid_from", "valid_to", "is_current", "row_hash").write.format("delta").saveAsTable(target)
        n = int((DeltaTable.forName(spark, target).history(1).select("operationMetrics").collect()[0][0] or {}).get("numOutputRows", 0))
        return {"keys": ev.select(*keys).distinct().count(), "inserted": n, "updated": 0, "deleted": 0}

    table = DeltaTable.forName(spark, target)
    expected, actual = set(business) | set(SCD_COLS), set(table.toDF().columns)
    if expected != actual:
        raise HistoryError(f"表 {target} の列が入力と合いません（表だけ: {sorted(actual - expected)} / 入力だけ: {sorted(expected - actual)}）")

    affected = ev.select(*keys).distinct()
    old = table.toDF().join(affected, list(keys), "left_semi")
    # 既存の版をイベントに戻す。版の終わりと次の版の始まりが離れていれば、そこに削除があった
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy("valid_from")
    old_marked = old.withColumn("_next_from", F.lead("valid_from").over(w))
    old_events = old_marked.select(*business, F.col("valid_from").alias("_eff"), F.lit(False).alias("_deleted"), "row_hash", F.lit(0).alias("_new"))
    old_deletes = old_marked.filter(F.col("valid_to").isNotNull() & (F.col("_next_from").isNull() | (F.col("_next_from") > F.col("valid_to")))).select(
        *business, F.col("valid_to").alias("_eff"), F.lit(True).alias("_deleted"), "row_hash", F.lit(0).alias("_new")
    )
    merged = old_events.unionByName(old_deletes).unionByName(ev.select(*business, "_eff", "_deleted", "row_hash", "_new"))
    # 同じキー・同じ日時に既存と新規があれば、新規（訂正）を採用する
    merged = merged.withColumn("_rn", F.row_number().over(same_time.orderBy(F.col("_new").desc()))).filter("_rn = 1").drop("_rn", "_new")
    new_versions = build_versions(merged, keys).select(*business, "valid_from", "valid_to", "is_current", "row_hash")

    # 置き換え: 新しい版にある行は追加か更新、既存にだけある行（期間が変わって消える版）は削除。1 回の MERGE で行う
    old_keys = old.select(*[F.col(k).alias(f"_o_{k}") for k in keys], F.col("valid_from").alias("_o_from"))
    cond = [F.col(k) == F.col(f"_o_{k}") for k in keys] + [F.col("valid_from") == F.col("_o_from")]
    staged = new_versions.join(old_keys, cond, "full_outer")
    staged = staged.select(
        *[F.coalesce(F.col(k), F.col(f"_o_{k}")).alias(k) for k in keys],
        *[F.col(c) for c in attrs],
        F.coalesce(F.col("valid_from"), F.col("_o_from")).alias("valid_from"),
        "valid_to", "is_current", "row_hash",
        F.col("row_hash").isNull().alias("_remove"),  # 新しい版がない = 削除する既存の行
    )
    payload = attrs + ["valid_to", "is_current", "row_hash"]
    changed = " OR ".join(f"NOT (t.{_q(c)} <=> s.{_q(c)})" for c in payload)
    values = {c: f"s.{_q(c)}" for c in business + ["valid_from", "valid_to", "is_current", "row_hash"]}
    (
        table.alias("t")
        .merge(staged.alias("s"), " AND ".join(f"t.{_q(k)} = s.{_q(k)}" for k in keys) + " AND t.valid_from = s.valid_from")
        .whenMatchedDelete(condition="s._remove")
        .whenMatchedUpdate(condition=f"NOT s._remove AND ({changed})", set={c: f"s.{_q(c)}" for c in payload})
        .whenNotMatchedInsert(condition="NOT s._remove", values=values)
        .execute()
    )
    m = {k: int(v) for k, v in (table.history(1).select("operationMetrics").collect()[0][0] or {}).items() if str(v).isdigit()}
    return {"keys": affected.count(), "inserted": m.get("numTargetRowsInserted", 0), "updated": m.get("numTargetRowsUpdated", 0), "deleted": m.get("numTargetRowsDeleted", 0)}


def check_history(df: DataFrame, keys: Sequence[str]) -> dict[str, int]:
    """SCD2 の表の整合性を調べる（0 がすべて正常）。

    overlaps: 期間が重なる版 / multiple_current: 現在の版が複数あるキー / inverted: valid_to <= valid_from の版 /
    flag_mismatch: is_current と valid_to が食い違う版。
    """
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy("valid_from")
    marked = df.withColumn("_next", F.lead("valid_from").over(w))
    row = marked.agg(
        F.sum((F.col("_next").isNotNull() & (F.col("valid_to").isNull() | (F.col("valid_to") > F.col("_next")))).cast("long")).alias("overlaps"),
        F.sum((F.col("valid_to").isNotNull() & (F.col("valid_to") <= F.col("valid_from"))).cast("long")).alias("inverted"),
        F.sum((F.col("is_current") != F.col("valid_to").isNull()).cast("long")).alias("flag_mismatch"),
    ).collect()[0]
    multiple = df.filter("is_current").groupBy(*keys).count().filter("count > 1").count()
    return {"overlaps": int(row["overlaps"] or 0), "multiple_current": multiple, "inverted": int(row["inverted"] or 0), "flag_mismatch": int(row["flag_mismatch"] or 0)}
