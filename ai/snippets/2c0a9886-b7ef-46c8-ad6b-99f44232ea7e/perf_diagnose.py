"""Spark の処理が遅いときの診断と対処（PySpark）: キーの偏り、偏りに強い結合、実行計画の問題点、表の区切り方の見直し。

- key_skew: 結合・集計のキーが、特定の値に偏っていないかを調べる（一部のタスクだけが終わらない原因）
- salted_join: 偏ったキーを複数に散らして結合する（結果は通常の結合と同じ）
- analyze_plan / plan_findings: 実行計画から、直積・全件の走査・区切りの絞り込み漏れなどを見つける
- layout_advice: 表の大きさとファイル数から、パーティションやクラスタリングの見直し点を出す
どれも「調べる」ための部品。まず AQE（適応的クエリ実行）と統計情報が有効かを確かめ、それでも遅い箇所に使う。
Databricks（DBR 13 以上）とローカルの PySpark 3.5 以上で動く。Photon・サーバーレスでは、計画の表記が異なることがある。
"""
from __future__ import annotations

import contextlib
import io
import re
from typing import Any, Mapping, Sequence

from pyspark.sql import DataFrame
from pyspark.sql import functions as F

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
GB = 1024**3


class DiagnoseError(ValueError):
    """指定の誤り。"""


def _cols(df: DataFrame, cols: Sequence[str]) -> None:
    if not cols:
        raise DiagnoseError("列を指定してください")
    for c in cols:
        if not _COL.match(c) or c not in df.columns:
            raise DiagnoseError(f"列がありません、または名前が不正です: {c!r}")


def key_skew(df: DataFrame, keys: Sequence[str], *, top: int = 10, share_threshold: float = 0.2) -> dict[str, Any]:
    """キーごとの行数の偏りを調べる。

    戻り値: {'rows', 'distinct_keys', 'null_keys', 'top': [{'key', 'rows', 'share'}], 'max_share', 'skewed'}。
    skewed は、最も多いキー（NULL を含む）の割合が share_threshold を超えたとき True。
    NULL のキーは結合では一致しないが、集計や並べ替えでは 1 か所に集まるので、偏りとして数える。
    """
    _cols(df, keys)
    if top < 1 or not 0 < share_threshold <= 1:
        raise DiagnoseError("top は 1 以上、share_threshold は 0〜1 にしてください")
    counts = df.groupBy(*keys).count()
    null_key = F.lit(False)
    for k in keys:
        null_key = null_key | F.col(k).isNull()
    summary = counts.agg(F.sum("count").alias("rows"), F.count(F.lit(1)).alias("distinct"), F.sum(F.when(null_key, F.col("count")).otherwise(0)).alias("nulls")).collect()[0]
    rows = int(summary["rows"] or 0)
    head = counts.orderBy(F.col("count").desc(), *[F.col(k).asc_nulls_last() for k in keys]).limit(top).collect()
    top_rows = [{"key": {k: r[k] for k in keys}, "rows": int(r["count"]), "share": (r["count"] / rows) if rows else 0.0} for r in head]
    max_share = top_rows[0]["share"] if top_rows else 0.0
    return {"rows": rows, "distinct_keys": int(summary["distinct"] or 0), "null_keys": int(summary["nulls"] or 0), "top": top_rows, "max_share": max_share, "skewed": max_share > share_threshold}


def salted_join(left: DataFrame, right: DataFrame, keys: Sequence[str], *, buckets: int = 16, how: str = "inner") -> DataFrame:
    """偏ったキーを buckets 個に散らして結合する。left が大きく偏った側、right が小さい側（buckets 倍に増やす）。

    結果は left.join(right, keys, how) と同じ。how は inner / left だけ（右側を複製するので、right / full は正しくならない）。
    right が十分小さいなら、こちらではなくブロードキャスト結合（F.broadcast(right)）を使う。
    """
    _cols(left, keys)
    _cols(right, keys)
    if how not in ("inner", "left"):
        raise DiagnoseError("how は inner か left にしてください")
    if not isinstance(buckets, int) or buckets < 2 or buckets > 1000:
        raise DiagnoseError("buckets は 2〜1000 の整数にしてください")
    for name in ("_salt",):
        if name in left.columns or name in right.columns:
            raise DiagnoseError(f"列名 {name} は使えません")
    salted_left = left.withColumn("_salt", (F.rand(seed=17) * buckets).cast("int"))
    salted_right = right.withColumn("_salt", F.explode(F.sequence(F.lit(0), F.lit(buckets - 1))))
    return salted_left.join(salted_right, [*keys, "_salt"], how).drop("_salt")


def plan_text(df: DataFrame) -> str:
    """DataFrame の実行計画を文字列で返す（explain の出力を受け取る。Spark Connect でも動く）。"""
    buffer = io.StringIO()
    with contextlib.redirect_stdout(buffer):
        df.explain(mode="formatted")
    return buffer.getvalue()


def analyze_plan(plan: str, *, partitioned_tables: Sequence[str] = ()) -> list[dict[str, str]]:
    """実行計画（explain の formatted 形式）から、遅さの原因になりやすい点を見つける。戻り値は [{'issue', 'detail', 'advice'}]。

    partitioned_tables: パーティションで区切られている表の名前（'schema.table' など、計画の Scan の行に現れる形）。
    渡した表の読み取りに、区切りの列での絞り込みがなければ指摘する（計画からは、表が区切られているかどうかは分からないため）。
    """
    findings: list[dict[str, str]] = []
    add = lambda issue, detail, advice: findings.append({"issue": issue, "detail": detail, "advice": advice})  # noqa: E731
    if re.search(r"\bCartesianProduct\b", plan):
        add("cartesian_product", "結合条件のない結合（直積）があります", "結合条件の書き漏れ・列名の誤りを確認する。意図した直積なら、片方を小さくしてからにする")
    if re.search(r"\bBroadcastNestedLoopJoin\b", plan):
        add("nested_loop_join", "等号以外の条件（範囲・OR・不等号）での結合があります", "等号で結べるキーを条件に加える。範囲の結合は、区間を区切る列（日付など）で先に絞る")
    joins = len(re.findall(r"^\(\d+\) SortMergeJoin\b|\+- \*?\(?\d*\)? ?SortMergeJoin\b|\bSortMergeJoin\b", plan, flags=re.M))
    if joins >= 4:
        add("many_shuffle_joins", f"並べ替えを伴う結合が {joins} 回あります", "小さい表はブロードキャストにする（統計情報を更新する / F.broadcast）。同じキーでの結合はまとめる")
    if partitioned_tables:
        # 計画を「(番号) 演算子」のブロックに分け、対象の表の Scan に PartitionFilters があるかを見る
        for block in re.split(r"\n(?=\(\d+\) )", plan):
            header = block.split("\n", 1)[0]
            if not re.match(r"\(\d+\) (Scan|FileScan|BatchScan|PhotonScan)", header):
                continue
            for table in partitioned_tables:
                if re.search(rf"(?<!\w){re.escape(table)}(?!\w)", header) and not re.search(r"PartitionFilters: \[[^\]]", block):
                    add("no_partition_pruning", f"{table} を、区切り（パーティション）で絞り込まずに読んでいます", "WHERE に区切りの列を入れる。列に関数をかけていないか（to_date(ts) など）を確認する")
    if re.search(r"\bBatchEvalPython\b|\bArrowEvalPython\b|\bPythonUDF\b", plan):
        add("python_udf", "Python の UDF が使われています", "組み込みの関数（pyspark.sql.functions）で書き直す。必要なら pandas UDF にする")
    if re.search(r"\bCollectLimit\b|\bTakeOrderedAndProject\b", plan) is None and re.search(r"\bSort\b[^\n]*\bglobal\b|\bSort \[[^\]]*\], true", plan):
        add("global_sort", "全体の並べ替えがあります", "書き込みの前の orderBy は、必要な場合だけにする（区切りごとの並べ替えで足りないかを確認する）")
    if re.search(r"Exchange SinglePartition|Arguments: SinglePartition\b", plan):
        add("single_partition", "すべての行を 1 つの区画に集める処理があります", "partitionBy のないウィンドウ関数・全体の集計・coalesce(1) を確認する")
    return findings


def plan_findings(df: DataFrame, *, partitioned_tables: Sequence[str] = ()) -> list[dict[str, str]]:
    """DataFrame の実行計画を取り出して analyze_plan にかける。"""
    return analyze_plan(plan_text(df), partitioned_tables=partitioned_tables)


def layout_advice(detail: Mapping[str, Any], *, partition_count: int | None = None) -> list[str]:
    """DESCRIBE DETAIL の結果（sizeInBytes / numFiles / partitionColumns / clusteringColumns）から、区切り方の見直し点を出す。

    partition_count: 区切りの値の種類の数（SELECT count(DISTINCT 区切りの列) の結果）。分かれば渡す。
    """
    size, files = int(detail.get("sizeInBytes") or 0), int(detail.get("numFiles") or 0)
    partitions = list(detail.get("partitionColumns") or [])
    clustering = list(detail.get("clusteringColumns") or [])
    advice: list[str] = []
    if partitions and clustering:
        advice.append("パーティションとリキッドクラスタリングは併用できません。どちらかにする")
    if partitions and size < 1024 * GB:
        advice.append(f"表が {size / GB:.1f} GB と小さいのに、{', '.join(partitions)} で区切られています。1 TB 未満の表は区切らず、リキッドクラスタリング（CLUSTER BY）を検討する")
    if partitions and partition_count:
        per_partition = size / partition_count
        if per_partition < GB:
            advice.append(f"区切り 1 つあたり {per_partition / 1024**2:.0f} MB しかありません（{partition_count} 個）。区切りが細かすぎる（1 GB 以上を目安に、粒度を粗くする）")
    if files and size / files < 16 * 1024**2 and files >= 100:
        advice.append(f"平均 {size / files / 1024**2:.1f} MB の小さなファイルが {files} 個あります。OPTIMIZE で統合する（書き込みの回数や区切りの細かさも見直す）")
    if not partitions and not clustering and size >= 100 * GB:
        advice.append(f"表が {size / GB:.0f} GB あり、区切りもクラスタリングもありません。よく絞り込む列で CLUSTER BY する")
    return advice
