"""データ品質の検査（PySpark）。ルールを宣言し、行ごとの合否・隔離・集計・しきい値での停止を行う。

- ルールは SQL の条件式（成り立つべき条件）。評価結果が NULL の行は「不合格」として扱う
  （`amount > 0` は amount が NULL のとき NULL になり、素通りさせると欠損を見逃すため）
- severity='error' の不合格は隔離（quarantine）へ、'warn' は記録だけして通す
- 同じルールを Lakeflow 宣言型パイプライン（DLT）の expectations にも渡せる（to_dlt_expectations）
Databricks（DBR 13 以上）とローカルの PySpark 3.4 以上で動く。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable, Sequence

from pyspark.sql import DataFrame
from pyspark.sql import Window
from pyspark.sql import functions as F

FAILED_COL = "_dq_failed"
WARN_COL = "_dq_warnings"
_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,99}$")
_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")


class DataQualityError(Exception):
    """品質がしきい値を満たさない。summary に集計結果を持つ。"""

    def __init__(self, message: str, summary: list[dict]):
        super().__init__(message)
        self.summary = summary


@dataclass(frozen=True)
class Rule:
    name: str
    condition: str  # 成り立つべき条件（SQL）。unique_cols を指定した場合は使わない
    severity: str = "error"  # 'error': 隔離する / 'warn': 記録だけ
    unique_cols: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if not _NAME.match(self.name):
            raise ValueError(f"ルール名が不正です（英数字とアンダースコア）: {self.name!r}")
        if self.severity not in ("error", "warn"):
            raise ValueError(f"severity は error / warn のいずれかです: {self.severity!r}")
        if not self.unique_cols and not self.condition.strip():
            raise ValueError(f"条件が空です: {self.name}")


def _col(name: str) -> str:
    if not _COL.match(name):
        raise ValueError(f"列名が不正です: {name!r}")
    return f"`{name}`"


def _literal(value: object) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("NaN / 無限大は使えません")
        return repr(value)
    if isinstance(value, str):
        return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"
    raise ValueError(f"未対応の値です: {value!r}")


def not_null(col: str, severity: str = "error") -> Rule:
    return Rule(f"{col}_not_null", f"{_col(col)} IS NOT NULL", severity)


def not_blank(col: str, severity: str = "error") -> Rule:
    """NULL でも空文字（空白だけ）でもない。"""
    return Rule(f"{col}_not_blank", f"{_col(col)} IS NOT NULL AND length(trim({_col(col)})) > 0", severity)


def in_set(col: str, values: Sequence[object], severity: str = "error") -> Rule:
    if not values:
        raise ValueError("values が空です")
    return Rule(f"{col}_in_set", f"{_col(col)} IN ({', '.join(_literal(v) for v in values)})", severity)


def between(col: str, low: object = None, high: object = None, severity: str = "error") -> Rule:
    """low 以上 high 以下（片方だけでもよい）。"""
    if low is None and high is None:
        raise ValueError("low か high のどちらかを指定してください")
    parts = ([f"{_col(col)} >= {_literal(low)}"] if low is not None else []) + ([f"{_col(col)} <= {_literal(high)}"] if high is not None else [])
    return Rule(f"{col}_in_range", " AND ".join(parts), severity)


def matches(col: str, pattern: str, severity: str = "error") -> Rule:
    """正規表現（Java の書式）に全体が一致する。"""
    re.compile(pattern)  # 明らかな誤りを先に検出する（Java と完全に同じ書式ではない）
    anchored = pattern if pattern.startswith("^") else f"^(?:{pattern})$"
    return Rule(f"{col}_matches", f"{_col(col)} RLIKE {_literal(anchored)}", severity)


def unique(cols: Sequence[str], severity: str = "error", name: str | None = None) -> Rule:
    """列の組が重複しない。重複した行は、すべて不合格にする（どれが正しいかは決められないため）。"""
    if not cols:
        raise ValueError("cols が空です")
    for c in cols:
        _col(c)
    return Rule(name or f"{'_'.join(cols)}_unique", "", severity, tuple(cols))


def expr(name: str, condition: str, severity: str = "error") -> Rule:
    """任意の SQL の条件式（例: 'shipped_at >= ordered_at'）。式は信頼できる設定から渡す（利用者の入力を入れない）。"""
    return Rule(name, condition, severity)


def apply_rules(df: DataFrame, rules: Iterable[Rule]) -> DataFrame:
    """各行に、不合格だったルール名の配列（_dq_failed: error / _dq_warnings: warn）を付ける。"""
    rules = list(rules)
    names = [r.name for r in rules]
    if len(set(names)) != len(names):
        raise ValueError(f"ルール名が重複しています: {sorted({n for n in names if names.count(n) > 1})}")
    for reserved in (FAILED_COL, WARN_COL):
        if reserved in df.columns:
            raise ValueError(f"列 {reserved} は既にあります（apply_rules を 2 回かけていないか確認する）")
    out = df
    flags: dict[str, list] = {"error": [], "warn": []}
    temp: list[str] = []
    for r in rules:
        if r.unique_cols:
            tmp = f"_dq_cnt_{r.name}"
            # NULL を含むキーは一意とはみなさない（NULL 同士は等しくないので、別途 not_null で検査する）
            out = out.withColumn(tmp, F.count(F.lit(1)).over(Window.partitionBy(*[F.col(c) for c in r.unique_cols])))
            temp.append(tmp)
            ok = F.col(tmp) == 1
        else:
            ok = F.coalesce(F.expr(r.condition).cast("boolean"), F.lit(False))  # NULL は不合格
        flags[r.severity].append(F.when(~ok, F.lit(r.name)))
    empty = F.array().cast("array<string>")
    out = out.withColumn(FAILED_COL, F.array_compact(F.array(*flags["error"])) if flags["error"] else empty)
    out = out.withColumn(WARN_COL, F.array_compact(F.array(*flags["warn"])) if flags["warn"] else empty)
    return out.drop(*temp)


def split(checked: DataFrame) -> tuple[DataFrame, DataFrame]:
    """(合格の行, 隔離する行) に分ける。合格側からは検査用の _dq_failed を外す（_dq_warnings は残す）。"""
    valid = checked.filter(F.size(F.col(FAILED_COL)) == 0).drop(FAILED_COL)
    quarantine = checked.filter(F.size(F.col(FAILED_COL)) > 0)
    return valid, quarantine


def summarize(checked: DataFrame, rules: Iterable[Rule]) -> list[dict]:
    """ルールごとの不合格の件数と割合を返す（1 回の集計で求める）。"""
    rules = list(rules)
    aggs = [F.count(F.lit(1)).alias("_total")]
    for r in rules:
        source = FAILED_COL if r.severity == "error" else WARN_COL
        aggs.append(F.sum(F.array_contains(F.col(source), r.name).cast("long")).alias(r.name))
    row = checked.agg(*aggs).collect()[0]
    total = row["_total"]
    return [{"rule": r.name, "severity": r.severity, "failed": int(row[r.name] or 0), "total": int(total), "ratio": (int(row[r.name] or 0) / total) if total else 0.0} for r in rules]


def enforce(summary: list[dict], *, max_error_ratio: float = 0.0, max_warn_ratio: float | None = None, min_rows: int = 1) -> None:
    """しきい値を超えたら DataQualityError（ジョブを失敗させ、後続の層へ流さない）。

    min_rows: 入力がこの件数に満たない場合も失敗にする（空の取り込みを「合格」にしないため）。
    """
    if not 0 <= max_error_ratio <= 1 or (max_warn_ratio is not None and not 0 <= max_warn_ratio <= 1):
        raise ValueError("割合は 0〜1 で指定してください")
    total = summary[0]["total"] if summary else 0
    problems = []
    if total < min_rows:
        problems.append(f"行数が {total} 件（最低 {min_rows} 件）")
    for s in summary:
        limit = max_error_ratio if s["severity"] == "error" else max_warn_ratio
        if limit is not None and s["ratio"] > limit:
            problems.append(f"{s['rule']}: {s['failed']}/{s['total']} 件（{s['ratio']:.2%} > {limit:.2%}）")
    if problems:
        raise DataQualityError("データ品質の検査に失敗: " + " / ".join(problems), summary)


def to_dlt_expectations(rules: Iterable[Rule], severity: str | None = None) -> dict[str, str]:
    """ルールを DLT の expectations（{名前: 条件}）にする。unique は行単位の条件にできないので含めない。

    NULL を不合格にするため、条件を coalesce(..., false) で包む。
    """
    return {r.name: f"coalesce(({r.condition}), false)" for r in rules if not r.unique_cols and (severity is None or r.severity == severity)}
