"""Delta テーブルの巻き戻しと調査（PySpark + Delta Lake）。

- rollback_on_failure: 複数の表を更新する処理が途中で失敗したら、始める前の版へすべて戻す
  （Delta のトランザクションは 1 つの表の中だけ。「Silver は更新したが Gold は失敗した」状態を残さないため）
- restore_table: 表を指定の版へ戻す（戻せるかを先に確かめ、dry_run で影響を確認できる）
- diff_versions: 2 つの版の間で、追加・削除・変更された行を調べる（誤った更新の調査）
- clone_for_test: 本番の表のシャロークローンを作り、データをコピーせずに検証用の表を用意する
- history_summary: 版ごとの操作と件数を一覧にする
戻す操作は、その間に他のジョブが行った書き込みも取り消す。同じ表へ書くジョブが他にないことを確かめてから使う。
Databricks（DBR 13 以上）と、ローカルの PySpark 3.5 以上 + delta-spark で動く。
"""
from __future__ import annotations

import re
from contextlib import contextmanager
from typing import Any, Iterator, Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F

_NAME = re.compile(r"^`?[A-Za-z_][A-Za-z0-9_]*`?(\.`?[A-Za-z_][A-Za-z0-9_]*`?){1,2}$")
_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")


class RecoveryError(ValueError):
    """指定の誤り、または戻せない状態。"""


def _table(table: str) -> str:
    if not isinstance(table, str) or not _NAME.match(table):
        raise RecoveryError(f"表名が不正です（schema.table か catalog.schema.table）: {table!r}")
    return table


def current_version(spark: SparkSession, table: str) -> int:
    return int(DeltaTable.forName(spark, _table(table)).history(1).select("version").collect()[0][0])


def history_summary(spark: SparkSession, table: str, limit: int = 20) -> list[dict[str, Any]]:
    """新しい順に、版・日時・操作・件数（書き込み / 更新 / 削除）・付けたメモを返す。"""
    rows = DeltaTable.forName(spark, _table(table)).history(int(limit)).select("version", "timestamp", "operation", "operationMetrics", "userMetadata").collect()
    pick = lambda m, *names: next((int(m[n]) for n in names if n in m and str(m[n]).isdigit()), 0)  # noqa: E731
    return [
        {
            "version": int(r["version"]), "timestamp": r["timestamp"], "operation": r["operation"], "note": r["userMetadata"],
            "rows_written": pick(r["operationMetrics"] or {}, "numOutputRows", "numTargetRowsInserted"),
            "rows_updated": pick(r["operationMetrics"] or {}, "numTargetRowsUpdated", "numUpdatedRows"),
            "rows_deleted": pick(r["operationMetrics"] or {}, "numTargetRowsDeleted", "numDeletedRows"),
        }
        for r in rows
    ]


def restore_table(spark: SparkSession, table: str, version: int, *, dry_run: bool = False) -> dict[str, Any]:
    """表を version の状態へ戻す（戻す操作も新しい版として記録されるので、戻したこと自体も取り消せる）。

    その版のファイルが VACUUM で消えている場合は、戻せない（RecoveryError）。
    戻り値: {'table', 'from_version', 'to_version', 'restored', 'rows_before', 'rows_after'}。
    """
    now = current_version(spark, table)
    if not isinstance(version, int) or version < 0 or version > now:
        raise RecoveryError(f"版の指定が不正です: {version}（現在は {now}）")
    try:
        rows_after = spark.read.option("versionAsOf", version).table(table).count()  # その版をまだ読めるかを確かめる
    except Exception as error:  # noqa: BLE001
        raise RecoveryError(f"{table} の版 {version} は読めません（VACUUM で消えているか、保持期間を過ぎている）: {str(error)[:200]}") from error
    result = {"table": table, "from_version": now, "to_version": version, "restored": False, "rows_before": spark.table(table).count(), "rows_after": rows_after}
    if dry_run or version == now:
        return result
    spark.sql(f"RESTORE TABLE {table} TO VERSION AS OF {version}")
    result["restored"] = True
    return result


@contextmanager
def rollback_on_failure(spark: SparkSession, tables: Sequence[str]) -> Iterator[dict[str, int | None]]:
    """with の中で例外が起きたら、tables を始める前の版へ戻してから、例外を投げ直す。

    始める前に存在しなかった表は、失敗時に削除する（中途半端に作られた表を残さない）。
    戻すのに失敗した表があれば、元の例外に加えてその内容を RecoveryError で伝える。
    成功した場合は何もしない。with の中の処理は、tables 以外へ書き込まないこと（外部への送信なども取り消せない）。
    """
    before: dict[str, int | None] = {t: (current_version(spark, t) if spark.catalog.tableExists(_table(t)) else None) for t in tables}
    try:
        yield before
    except BaseException as error:
        failures = []
        for table, version in before.items():
            try:
                if version is None:
                    spark.sql(f"DROP TABLE IF EXISTS {table}")
                elif current_version(spark, table) != version:
                    spark.sql(f"RESTORE TABLE {table} TO VERSION AS OF {version}")
            except Exception as restore_error:  # noqa: BLE001 - 残りの表も戻す
                failures.append(f"{table}: {type(restore_error).__name__}: {str(restore_error)[:200]}")
        if failures:
            raise RecoveryError(f"巻き戻しに失敗した表があります（手動で確認する）: {failures}。元の失敗: {type(error).__name__}: {error}") from error
        raise


def diff_versions(spark: SparkSession, table: str, from_version: int, to_version: int, keys: Sequence[str]) -> DataFrame:
    """2 つの版を比べ、違いのある行を返す。列 _change が 'added' / 'removed' / 'changed'。

    'changed' の行は新しい版の値を持ち、_changed_columns に変わった列名が入る。'removed' の行は古い版の値を持つ。
    """
    for k in keys:
        if not _COL.match(k):
            raise RecoveryError(f"列名が不正です: {k!r}")
    if not keys:
        raise RecoveryError("keys を指定してください")
    old = spark.read.option("versionAsOf", int(from_version)).table(_table(table))
    new = spark.read.option("versionAsOf", int(to_version)).table(table)
    common = [c for c in new.columns if c in old.columns and c not in keys]
    o = old.select(*[F.col(c).alias(f"_o_{c}") for c in old.columns], F.lit(True).alias("_in_o"))
    n = new.select("*", F.lit(True).alias("_in_n"))
    joined = n.join(o, [F.col(k).eqNullSafe(F.col(f"_o_{k}")) for k in keys], "full_outer")
    changed_cols = F.array_compact(F.array(*[F.when(~F.col(c).eqNullSafe(F.col(f"_o_{c}")), F.lit(c)) for c in common])) if common else F.array().cast("array<string>")
    change = F.when(F.col("_in_o").isNull(), "added").when(F.col("_in_n").isNull(), "removed").when(F.size(changed_cols) > 0, "changed")
    out_cols = [F.when(F.col("_in_n").isNull(), F.col(f"_o_{c}")).otherwise(F.col(c)).alias(c) if c in old.columns else F.col(c) for c in new.columns]
    return joined.select(*out_cols, change.alias("_change"), F.when(change == "changed", changed_cols).alias("_changed_columns")).filter(F.col("_change").isNotNull())


def clone_for_test(spark: SparkSession, source: str, target: str, *, version: int | None = None, replace: bool = False) -> None:
    """source のシャロークローンを target に作る（データのファイルはコピーせず、参照するだけ。すぐ作れて容量も増えない）。

    クローンへの書き込みは、元の表に影響しない。元の表で VACUUM が走ると、クローンが参照するファイルが消えることがある
    ので、長く使う検証には向かない（Databricks ではディープクローンを使う）。
    """
    if spark.catalog.tableExists(_table(target)) and not replace:
        raise RecoveryError(f"表が既にあります: {target}（置き換える場合は replace=True）")
    at = f" VERSION AS OF {int(version)}" if version is not None else ""
    _table(source)
    if replace:
        # 中身のある表をクローンで置き換えることはできない環境があるので、削除してから作り直す（検証用の表なので、一瞬なくなってよい）
        spark.sql(f"DROP TABLE IF EXISTS {target}")
    spark.sql(f"CREATE TABLE {target} SHALLOW CLONE {source}{at}")
