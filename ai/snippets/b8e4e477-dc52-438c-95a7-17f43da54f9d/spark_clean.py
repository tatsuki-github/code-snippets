"""Silver 層向けの整形（PySpark）。列名の統一・文字列の前後の空白と空文字・安全な型変換・日本時間の日付・入れ子の展開。

どの関数も DataFrame を受け取って DataFrame を返す（`df.transform(fn)` でつなげられる）。
型変換は「変換できなかった値を黙って NULL にしない」ことを重視し、失敗した列名を _cast_errors に残す。
Databricks（DBR 13 以上）とローカルの PySpark 3.5 以上で動く。
"""
from __future__ import annotations

import re
import unicodedata
from typing import Mapping, Sequence

from pyspark.sql import DataFrame
from pyspark.sql import functions as F
from pyspark.sql import types as T

CAST_ERRORS_COL = "_cast_errors"


def to_snake_case(name: str) -> str:
    """列名を snake_case にする（'Order ID' → 'order_id'、'totalAmountJPY' → 'total_amount_jpy'、全角英数字は半角に）。"""
    s = unicodedata.normalize("NFKC", name).strip()
    s = re.sub(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", "_", s)
    s = re.sub(r"[^0-9A-Za-z぀-ヿ㐀-鿿]+", "_", s).strip("_").lower()
    if not s:
        raise ValueError(f"列名を変換できません: {name!r}")
    return f"_{s}" if s[0].isdigit() else s


def snake_case_columns(df: DataFrame) -> DataFrame:
    """すべての列名を snake_case にする。変換後に同じ名前になる列があれば例外（黙って片方を失わないため）。"""
    renamed = [to_snake_case(c) for c in df.columns]
    duplicates = sorted({c for c in renamed if renamed.count(c) > 1})
    if duplicates:
        raise ValueError(f"変換後の列名が重複します: {duplicates}")
    return df.toDF(*renamed)


def trim_strings(df: DataFrame, *, empty_to_null: bool = True, columns: Sequence[str] | None = None) -> DataFrame:
    """文字列の列の前後の空白（全角空白・タブ・改行を含む）を除き、空になった値を NULL にする。"""
    targets = set(columns) if columns is not None else {f.name for f in df.schema.fields if isinstance(f.dataType, T.StringType)}
    missing = targets - set(df.columns)
    if missing:
        raise ValueError(f"列がありません: {sorted(missing)}")
    cols = []
    for f in df.schema.fields:
        if f.name in targets and isinstance(f.dataType, T.StringType):
            c = F.regexp_replace(F.col(f"`{f.name}`"), r"^[\s　]+|[\s　]+$", "")
            cols.append((F.when(c == "", F.lit(None)).otherwise(c) if empty_to_null else c).alias(f.name))
        else:
            cols.append(F.col(f"`{f.name}`"))
    return df.select(*cols)


def safe_cast(df: DataFrame, types: Mapping[str, str]) -> DataFrame:
    """列を指定の型へ変換する。変換できない値は NULL にし、その列名を _cast_errors（array<string>）に残す。

    元から NULL の値はエラーにしない。数値は「1,234」「¥1,234」のような区切り・通貨記号を除いてから変換する。
    ANSI モード（Databricks の既定）でも例外にならないよう try_cast を使う。
    """
    missing = set(types) - set(df.columns)
    if missing:
        raise ValueError(f"列がありません: {sorted(missing)}")
    casted: dict[str, object] = {}
    errors = []
    for name, target in types.items():
        if not re.match(r"^[A-Za-z0-9_ ,()<>:]+$", target):
            raise ValueError(f"型の指定が不正です: {target!r}")
        if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
            raise ValueError(f"列名が不正です（先に snake_case_columns をかける）: {name!r}")
        numeric = re.match(r"^(tinyint|smallint|int|integer|bigint|long|float|double|decimal)", target.strip().lower())
        source = f"regexp_replace(trim(`{name}`), '[,¥￥\\\\s]', '')" if numeric and isinstance(df.schema[name].dataType, T.StringType) else f"`{name}`"
        # try_cast は SQL の式として書く（Column.try_cast は Spark 4 以降のため）
        value = F.expr(f"try_cast({source} AS {target})")
        casted[name] = value
        errors.append(F.when(F.col(f"`{name}`").isNotNull() & value.isNull(), F.lit(name)))
    previous = F.col(CAST_ERRORS_COL) if CAST_ERRORS_COL in df.columns else F.array().cast("array<string>")
    # 判定は変換前の値で行うので、1 回の select で値とエラーを同時に求める
    columns = [casted[c].alias(c) if c in casted else F.col(f"`{c}`") for c in df.columns if c != CAST_ERRORS_COL]
    return df.select(*columns, (F.array_union(previous, F.array_compact(F.array(*errors))) if errors else previous).alias(CAST_ERRORS_COL))


def to_jst_date(df: DataFrame, source: str, target: str) -> DataFrame:
    """UTC の timestamp 列から、日本時間での日付の列を作る（売上日・集計日のずれを防ぐ）。"""
    if not isinstance(df.schema[source].dataType, (T.TimestampType, T.TimestampNTZType)):
        raise ValueError(f"{source} は timestamp 型にしてください（文字列は先に safe_cast で変換する）")
    return df.withColumn(target, F.to_date(F.from_utc_timestamp(F.col(f"`{source}`"), "Asia/Tokyo")))


def flatten_struct(df: DataFrame, *, separator: str = "_", max_depth: int = 5) -> DataFrame:
    """struct の列を '親_子' の列に展開する（配列と map はそのまま）。"""
    def walk(fields, prefix_path: str, prefix_name: str, depth: int):
        for f in fields:
            path = f"{prefix_path}.`{f.name}`" if prefix_path else f"`{f.name}`"
            name = f"{prefix_name}{separator}{f.name}" if prefix_name else f.name
            if isinstance(f.dataType, T.StructType) and depth < max_depth:
                yield from walk(f.dataType.fields, path, name, depth + 1)
            else:
                yield F.col(path).alias(name), name

    pairs = list(walk(df.schema.fields, "", "", 0))
    names = [n for _, n in pairs]
    duplicates = sorted({n for n in names if names.count(n) > 1})
    if duplicates:
        raise ValueError(f"展開後の列名が重複します: {duplicates}")
    return df.select(*[c for c, _ in pairs])


def drop_exact_duplicates(df: DataFrame, *, ignore: Sequence[str] = ()) -> DataFrame:
    """全列が同じ行を 1 行にする（取り込みの監査列など、ignore の列は比べない）。"""
    keys = [c for c in df.columns if c not in set(ignore)]
    if not keys:
        raise ValueError("比べる列がありません")
    return df.dropDuplicates(keys)
