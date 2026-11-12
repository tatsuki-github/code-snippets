"""Delta の表の保守（小さなファイルの統合・古いファイルの削除）を、表の状態から判断して実行する（PySpark）。

- plan_maintenance: DESCRIBE DETAIL の結果から、OPTIMIZE が必要かを決める（純粋関数。Spark 不要）
- run_maintenance: OPTIMIZE と VACUUM を実行し、結果を返す
- VACUUM の保持期間は 7 日（168 時間）未満にできない（実行中の読み取りやタイムトラベルを壊さないため）
Unity Catalog のマネージドテーブルで「予測最適化」が有効なら、Databricks が自動で行うので不要。
外部テーブル・予測最適化を使わない環境・ローカルの delta-spark で使う。
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Mapping, Sequence

MIN_RETENTION_HOURS = 168
_NAME = re.compile(r"^`?[A-Za-z_][A-Za-z0-9_]*`?(\.`?[A-Za-z_][A-Za-z0-9_]*`?){1,2}$")
_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


class MaintenanceError(ValueError):
    """保守の設定の誤り。"""


@dataclass(frozen=True)
class MaintenancePolicy:
    small_file_mb: float = 32.0  # 平均がこれより小さければ「小さなファイルが多い」とみなす
    min_files: int = 20  # ファイルがこれより少なければ統合しない（小さな表を毎回書き換えない）
    zorder_by: tuple[str, ...] = ()  # リキッドクラスタリングの表では指定しない（OPTIMIZE だけでクラスタリングされる）
    vacuum: bool = True
    retention_hours: int = MIN_RETENTION_HOURS

    def __post_init__(self) -> None:
        if self.retention_hours < MIN_RETENTION_HOURS:
            raise MaintenanceError(f"retention_hours は {MIN_RETENTION_HOURS}（7 日）以上にしてください: {self.retention_hours}")
        if self.small_file_mb <= 0 or self.min_files < 1:
            raise MaintenanceError("small_file_mb は 0 より大きく、min_files は 1 以上にしてください")
        for c in self.zorder_by:
            if not _COL.match(c):
                raise MaintenanceError(f"zorder_by の列名が不正です: {c!r}")


@dataclass(frozen=True)
class MaintenancePlan:
    optimize: bool
    vacuum: bool
    reasons: tuple[str, ...]
    zorder_by: tuple[str, ...] = ()
    retention_hours: int = MIN_RETENTION_HOURS
    statements: tuple[str, ...] = field(default=())


def check_table_name(table: str) -> str:
    if not isinstance(table, str) or not _NAME.match(table):
        raise MaintenanceError(f"表名が不正です（schema.table か catalog.schema.table）: {table!r}")
    return table


def plan_maintenance(table: str, detail: Mapping[str, Any], policy: MaintenancePolicy = MaintenancePolicy()) -> MaintenancePlan:
    """DESCRIBE DETAIL の 1 行（numFiles / sizeInBytes / format / clusteringColumns）から、実行する内容を決める。"""
    check_table_name(table)
    if str(detail.get("format", "delta")).lower() != "delta":
        raise MaintenanceError(f"Delta の表ではありません: {table}（{detail.get('format')}）")
    files, size = int(detail.get("numFiles") or 0), int(detail.get("sizeInBytes") or 0)
    clustered = bool(detail.get("clusteringColumns"))
    if clustered and policy.zorder_by:
        raise MaintenanceError("リキッドクラスタリングの表に ZORDER BY は使えません（zorder_by を外す）")
    reasons: list[str] = []
    optimize = False
    if files < policy.min_files:
        reasons.append(f"ファイルが {files} 個（{policy.min_files} 個未満）なので統合しない")
    else:
        average_mb = size / files / 1024 / 1024
        if average_mb < policy.small_file_mb:
            optimize = True
            reasons.append(f"平均 {average_mb:.1f} MB のファイルが {files} 個あるので統合する")
        else:
            reasons.append(f"平均 {average_mb:.1f} MB（{policy.small_file_mb} MB 以上）なので統合しない")
    if policy.vacuum:
        reasons.append(f"{policy.retention_hours} 時間より古い不要なファイルを削除する")
    statements = []
    if optimize:
        statements.append(f"OPTIMIZE {table}" + (f" ZORDER BY ({', '.join(f'`{c}`' for c in policy.zorder_by)})" if policy.zorder_by else ""))
    if policy.vacuum:
        statements.append(f"VACUUM {table} RETAIN {policy.retention_hours} HOURS")
    return MaintenancePlan(optimize, policy.vacuum, tuple(reasons), policy.zorder_by, policy.retention_hours, tuple(statements))


def table_detail(spark: Any, table: str) -> dict[str, Any]:
    """DESCRIBE DETAIL の結果を dict で返す。"""
    return spark.sql(f"DESCRIBE DETAIL {check_table_name(table)}").collect()[0].asDict()


def run_maintenance(spark: Any, table: str, policy: MaintenancePolicy = MaintenancePolicy(), *, dry_run: bool = False) -> dict[str, Any]:
    """表の状態を調べ、必要な保守を実行する。dry_run=True なら計画だけを返す。

    戻り値: {'table', 'statements', 'reasons', 'files_before', 'files_after', 'executed'}。
    """
    before = table_detail(spark, table)
    plan = plan_maintenance(table, before, policy)
    result: dict[str, Any] = {"table": table, "statements": list(plan.statements), "reasons": list(plan.reasons), "files_before": int(before.get("numFiles") or 0), "files_after": int(before.get("numFiles") or 0), "executed": False}
    if dry_run:
        return result
    for statement in plan.statements:
        spark.sql(statement).collect()
    result["files_after"] = int(table_detail(spark, table).get("numFiles") or 0)
    result["executed"] = True
    return result


def run_for_tables(spark: Any, tables: Sequence[str], policy: MaintenancePolicy = MaintenancePolicy(), *, dry_run: bool = False) -> list[dict[str, Any]]:
    """複数の表を順に保守する。1 つが失敗しても残りを続け、失敗は 'error' に入れて返す（最後にまとめて判断する）。"""
    results = []
    for table in tables:
        try:
            results.append(run_maintenance(spark, table, policy, dry_run=dry_run))
        except Exception as error:  # noqa: BLE001 - 表ごとの失敗を集める
            results.append({"table": table, "error": f"{type(error).__name__}: {error}", "executed": False})
    return results
