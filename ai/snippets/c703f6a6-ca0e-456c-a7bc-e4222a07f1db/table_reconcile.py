"""2 つの表の突き合わせ（PySpark）。DWH からの移行・作り直し・並行稼働で、新旧のデータが一致することを確かめる。

- reconcile: キーで突き合わせ、片方にしかない行・値が違う行・列ごとの不一致の件数・見本を返す
  （数値と日時の許容誤差、文字列の前後の空白と空文字 / NULL の同一視を指定できる）
- column_profile: 件数・NULL の数・重複を除いた数・合計・最小・最大を列ごとに求める（行単位で比べられないときの比較用）
- profile_query: 同じ集計を移行元のデータベースで実行するための SQL を作る（標準的な SQL）
- compare_profiles: 2 つの集計結果を比べる
- to_markdown: 結果を報告書（Markdown）にする
Databricks（DBR 13 以上）とローカルの PySpark 3.5 以上で動く。
"""
from __future__ import annotations

import re
from typing import Any, Mapping, Sequence

from pyspark.sql import DataFrame
from pyspark.sql import functions as F
from pyspark.sql import types as T

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
_TABLE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*){0,2}$")


class ReconcileError(ValueError):
    """突き合わせの設定・入力の誤り。"""


def _check(df: DataFrame, cols: Sequence[str], what: str) -> None:
    for c in cols:
        if not _COL.match(c):
            raise ReconcileError(f"列名が不正です: {c!r}")
        if c not in df.columns:
            raise ReconcileError(f"{what}に列がありません: {c}")


def _duplicates(df: DataFrame, keys: Sequence[str]) -> tuple[int, int]:
    row = df.agg(F.count(F.lit(1)).alias("n"), F.countDistinct(F.struct(*[F.col(k) for k in keys])).alias("d")).collect()[0]
    return int(row["n"]), int(row["n"]) - int(row["d"])


def reconcile(
    source: DataFrame,
    target: DataFrame,
    keys: Sequence[str],
    *,
    compare_cols: Sequence[str] | None = None,
    tolerance: Mapping[str, float] | None = None,
    trim_strings: bool = False,
    empty_as_null: bool = False,
    sample: int = 20,
) -> dict[str, Any]:
    """source（移行元・正とする側）と target（移行先）をキーで突き合わせる。

    compare_cols: 比べる列（省略時は、両方にあるキー以外の列すべて）。
    tolerance: {列名: 許容する差}。数値は絶対値の差、timestamp は秒数の差がこの値以下なら一致とみなす。
    trim_strings / empty_as_null: 文字列の前後の空白を無視する / 空文字と NULL を同じとみなす
      （固定長の CHAR や、空文字を NULL として持つデータベースからの移行で使う）。
    戻り値の 'passed' は、片方だけの行・不一致・キーの重複がすべて 0 のとき True。
    キーが重複していると行が掛け合わされて件数が狂うので、重複がある場合は突き合わせを行わずに結果を返す。
    """
    if not keys:
        raise ReconcileError("keys を指定してください")
    _check(source, keys, "source")
    _check(target, keys, "target")
    cols = list(compare_cols) if compare_cols is not None else [c for c in source.columns if c in target.columns and c not in keys]
    _check(source, cols, "source")
    _check(target, cols, "target")
    tolerance = dict(tolerance or {})
    unknown = [c for c in tolerance if c not in cols]
    if unknown:
        raise ReconcileError(f"tolerance に、比べない列が指定されています: {unknown}")
    if any(v < 0 for v in tolerance.values()):
        raise ReconcileError("tolerance は 0 以上にしてください")
    if sample < 0 or sample > 1000:
        raise ReconcileError("sample は 0〜1000 にしてください")

    source_rows, source_dup = _duplicates(source, keys)
    target_rows, target_dup = _duplicates(target, keys)
    result: dict[str, Any] = {
        "keys": list(keys), "compared_columns": cols, "source_rows": source_rows, "target_rows": target_rows,
        "duplicate_keys_source": source_dup, "duplicate_keys_target": target_dup,
        "only_in_source": 0, "only_in_target": 0, "matched_rows": 0, "mismatched_rows": 0, "column_mismatches": {}, "samples": [],
        "only_in_source_columns": sorted(c for c in source.columns if c not in target.columns), "only_in_target_columns": sorted(c for c in target.columns if c not in source.columns),
        "passed": False,
    }
    if source_dup or target_dup:
        result["note"] = "キーが重複しているため、行の突き合わせは行っていません"
        return result

    s = source.select(*[F.col(k).alias(f"_s_{k}") for k in keys], *[F.col(c).alias(f"_s_{c}") for c in cols], F.lit(True).alias("_in_s"))
    t = target.select(*[F.col(k).alias(f"_t_{k}") for k in keys], *[F.col(c).alias(f"_t_{c}") for c in cols], F.lit(True).alias("_in_t"))
    joined = s.join(t, [F.col(f"_s_{k}").eqNullSafe(F.col(f"_t_{k}")) for k in keys], "full_outer")
    both = F.col("_in_s").isNotNull() & F.col("_in_t").isNotNull()

    def differs(c: str):
        a, b = F.col(f"_s_{c}"), F.col(f"_t_{c}")
        ta, tb = source.schema[c].dataType, target.schema[c].dataType
        if isinstance(ta, T.StringType) and isinstance(tb, T.StringType):
            if trim_strings:
                a, b = F.trim(a), F.trim(b)
            if empty_as_null:
                a, b = F.when(a == "", None).otherwise(a), F.when(b == "", None).otherwise(b)
        if c in tolerance:
            if isinstance(ta, (T.TimestampType, T.TimestampNTZType)) and isinstance(tb, (T.TimestampType, T.TimestampNTZType)):
                delta = F.abs(a.cast("double") - b.cast("double"))
            elif isinstance(ta, T.NumericType) and isinstance(tb, T.NumericType):
                delta = F.abs(a.cast("double") - b.cast("double"))
            else:
                raise ReconcileError(f"tolerance は数値か timestamp の列に指定してください: {c}")
            return ~(a.isNull() & b.isNull()) & F.coalesce(delta > F.lit(float(tolerance[c])), F.lit(True))
        if ta != tb:
            if isinstance(ta, T.NumericType) and isinstance(tb, T.NumericType):
                # 数値同士は、型（桁数・整数と小数）が違っても値で比べる。float / double が混ざる場合は double にそろえる
                common = "double" if isinstance(ta, (T.FloatType, T.DoubleType)) or isinstance(tb, (T.FloatType, T.DoubleType)) else "decimal(38,10)"
                a, b = a.cast(common), b.cast(common)
            else:  # それ以外は文字列にして比べる（日付と日時、数値と文字列の違いは不一致になる）
                a, b = a.cast("string"), b.cast("string")
        return ~a.eqNullSafe(b)

    flags = {c: (both & differs(c)) for c in cols}
    any_diff = F.lit(False)
    for f in flags.values():
        any_diff = any_diff | f
    row = joined.agg(
        F.sum(F.col("_in_t").isNull().cast("long")).alias("only_s"),
        F.sum(F.col("_in_s").isNull().cast("long")).alias("only_t"),
        F.sum(both.cast("long")).alias("matched"),
        F.sum(any_diff.cast("long")).alias("mismatched"),
        *[F.sum(f.cast("long")).alias(f"_d_{c}") for c, f in flags.items()],
    ).collect()[0]
    result.update(
        only_in_source=int(row["only_s"] or 0), only_in_target=int(row["only_t"] or 0), matched_rows=int(row["matched"] or 0), mismatched_rows=int(row["mismatched"] or 0),
        column_mismatches={c: int(row[f"_d_{c}"] or 0) for c in cols if int(row[f"_d_{c}"] or 0)},
    )
    if sample:
        key_of = lambda r, side: {k: r[f"_{side}_{k}"] for k in keys}  # noqa: E731
        for r in joined.filter(F.col("_in_t").isNull()).limit(sample).collect():
            result["samples"].append({"kind": "only_in_source", "key": key_of(r, "s")})
        for r in joined.filter(F.col("_in_s").isNull()).limit(sample).collect():
            result["samples"].append({"kind": "only_in_target", "key": key_of(r, "t")})
        if cols:
            marked = joined.filter(any_diff).select("*", *[f.alias(f"_d_{c}") for c, f in flags.items()]).limit(sample).collect()
            for r in marked:
                result["samples"].append({"kind": "mismatch", "key": key_of(r, "s"), "columns": {c: {"source": r[f"_s_{c}"], "target": r[f"_t_{c}"]} for c in cols if r[f"_d_{c}"]}})
    result["passed"] = not (result["only_in_source"] or result["only_in_target"] or result["mismatched_rows"])
    return result


def column_profile(df: DataFrame, columns: Sequence[str] | None = None) -> dict[str, dict[str, Any]]:
    """列ごとの集計（行数・NULL の数・重複を除いた数・数値は合計/最小/最大、それ以外は最小/最大の文字列）を 1 回で求める。

    行単位で比べられない場合（移行元が別のデータベースで、全件を持ってこられない）に、同じ集計を両側で取って比べる。
    """
    cols = list(columns) if columns is not None else df.columns
    _check(df, cols, "DataFrame")
    aggs = [F.count(F.lit(1)).alias("_rows")]
    for c in cols:
        col, numeric = F.col(c), isinstance(df.schema[c].dataType, T.NumericType)
        aggs += [F.sum(col.isNull().cast("long")).alias(f"{c}__nulls"), F.countDistinct(col).alias(f"{c}__distinct")]
        if numeric:
            aggs += [F.sum(col.cast("decimal(38,6)")).alias(f"{c}__sum"), F.min(col).alias(f"{c}__min"), F.max(col).alias(f"{c}__max")]
        else:
            aggs += [F.min(col.cast("string")).alias(f"{c}__min"), F.max(col.cast("string")).alias(f"{c}__max")]
    row = df.agg(*aggs).collect()[0].asDict()
    out: dict[str, dict[str, Any]] = {"_table": {"rows": int(row["_rows"])}}
    for c in cols:
        out[c] = {k.split("__", 1)[1]: v for k, v in row.items() if k.startswith(f"{c}__")}
        out[c]["nulls"] = int(out[c]["nulls"] or 0)
    return out


def profile_query(table: str, numeric_cols: Sequence[str], other_cols: Sequence[str] = ()) -> str:
    """column_profile と同じ集計を、移行元のデータベースで実行するための SQL を作る（標準的な SQL。1 行が返る）。

    結果の列名は '<列>__nulls' などで、column_profile の結果と同じ名前になる。結果を dict にして compare_profiles に渡す。
    """
    if not _TABLE.match(table):
        raise ReconcileError(f"表名が不正です: {table!r}")
    parts = ["COUNT(*) AS _rows"]
    for c in [*numeric_cols, *other_cols]:
        if not _COL.match(c):
            raise ReconcileError(f"列名が不正です: {c!r}")
        parts += [f"SUM(CASE WHEN {c} IS NULL THEN 1 ELSE 0 END) AS {c}__nulls", f"COUNT(DISTINCT {c}) AS {c}__distinct"]
        parts += [f"SUM({c}) AS {c}__sum", f"MIN({c}) AS {c}__min", f"MAX({c}) AS {c}__max"] if c in numeric_cols else [f"MIN(CAST({c} AS VARCHAR(4000))) AS {c}__min", f"MAX(CAST({c} AS VARCHAR(4000))) AS {c}__max"]
    return "SELECT\n  " + ",\n  ".join(parts) + f"\nFROM {table}"


def profile_from_row(row: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    """profile_query の結果（1 行）を、column_profile と同じ形にする。"""
    out: dict[str, dict[str, Any]] = {"_table": {"rows": int(row["_rows"])}}
    for name, value in row.items():
        if "__" in name:
            col, metric = name.split("__", 1)
            out.setdefault(col, {})[metric] = value
    return out


def compare_profiles(source: Mapping[str, Mapping[str, Any]], target: Mapping[str, Mapping[str, Any]], *, tolerance: float = 0.0, ignore: Sequence[str] = ()) -> list[dict[str, Any]]:
    """2 つの集計結果の違いを返す（空なら一致）。数値は tolerance 以内の差を一致とみなす。

    ignore: 比べない指標（例: ['min', 'max']。文字列の並び順がデータベースによって違う場合など）。
    """
    diffs: list[dict[str, Any]] = []
    for col in sorted(set(source) | set(target)):
        a, b = source.get(col), target.get(col)
        if a is None or b is None:
            diffs.append({"column": col, "metric": "(列)", "source": "あり" if a is not None else "なし", "target": "あり" if b is not None else "なし"})
            continue
        for metric in sorted(set(a) | set(b)):
            if metric in ignore:
                continue
            x, y = a.get(metric), b.get(metric)
            try:
                same = (x is None and y is None) or (x is not None and y is not None and abs(float(x) - float(y)) <= tolerance)
            except (TypeError, ValueError):
                same = str(x) == str(y)
            if not same:
                diffs.append({"column": col, "metric": metric, "source": x, "target": y})
    return diffs


def to_markdown(result: Mapping[str, Any], *, title: str = "データ突合の結果") -> str:
    """reconcile の結果を、報告書（Markdown）にする。"""
    cell = lambda v: str(v).replace("|", "\\|").replace("\n", " ")  # noqa: E731
    lines = [
        f"# {title}", "", f"判定: **{'一致' if result['passed'] else '不一致'}**", "",
        "| 項目 | 件数 |", "|---|---:|",
        f"| 移行元の行数 | {result['source_rows']} |", f"| 移行先の行数 | {result['target_rows']} |",
        f"| 移行元だけにある行 | {result['only_in_source']} |", f"| 移行先だけにある行 | {result['only_in_target']} |",
        f"| 両方にある行 | {result['matched_rows']} |", f"| 値が違う行 | {result['mismatched_rows']} |",
        f"| キーの重複（移行元 / 移行先） | {result['duplicate_keys_source']} / {result['duplicate_keys_target']} |",
    ]
    if result.get("note"):
        lines += ["", f"注意: {result['note']}"]
    if result["column_mismatches"]:
        lines += ["", "## 列ごとの不一致", "", "| 列 | 件数 |", "|---|---:|", *[f"| {cell(c)} | {n} |" for c, n in sorted(result["column_mismatches"].items(), key=lambda x: -x[1])]]
    for label, key in (("移行元だけにある列", "only_in_source_columns"), ("移行先だけにある列", "only_in_target_columns")):
        if result.get(key):
            lines += ["", f"{label}: {', '.join(result[key])}"]
    if result["samples"]:
        lines += ["", "## 見本", "", "| 種類 | キー | 列 | 移行元 | 移行先 |", "|---|---|---|---|---|"]
        for s in result["samples"]:
            key = ", ".join(f"{k}={v}" for k, v in s["key"].items())
            if s["kind"] == "mismatch":
                lines += [f"| 値が違う | {cell(key)} | {cell(c)} | {cell(v['source'])} | {cell(v['target'])} |" for c, v in s["columns"].items()]
            else:
                lines.append(f"| {'移行元だけ' if s['kind'] == 'only_in_source' else '移行先だけ'} | {cell(key)} | | | |")
    return "\n".join(lines) + "\n"
