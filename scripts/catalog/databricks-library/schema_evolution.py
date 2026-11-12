"""Delta テーブルのスキーマを、あるべき定義へ安全に近づける（PySpark + Delta Lake）。

- diff_schema: 現在のスキーマと、あるべきスキーマの差を「追加・型の拡張・NOT NULL の解除（安全）」と
  「列の削除・型の変更・NOT NULL の追加（データを壊しうる）」に分類する。入れ子（struct）の中も見る
- plan_changes: 安全な変更だけを ALTER TABLE 文にし、危険な変更は理由つきで止める
- apply_schema: 計画を実行する（dry_run で文だけを確認できる）
- check_contract: 取り込む DataFrame が、取り決めたスキーマ（データ契約）に合っているかを調べる
列の改名は、差分からは「削除 + 追加」にしか見えない。改名は rename_column を明示的に呼ぶ（列マッピングを有効にする）。
Databricks（DBR 15.4 以上で型の拡張）と、ローカルの PySpark 3.5 以上 + delta-spark 4 で動く。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Sequence

from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import types as T

_NAME = re.compile(r"^`?[A-Za-z_][A-Za-z0-9_]*`?(\.`?[A-Za-z_][A-Za-z0-9_]*`?){1,2}$")
_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
_INTEGRAL = [T.ByteType, T.ShortType, T.IntegerType, T.LongType]
SAFE = ("add_column", "widen_type", "drop_not_null")


class SchemaError(ValueError):
    """スキーマの指定の誤り、または安全に適用できない変更。"""


@dataclass(frozen=True)
class Change:
    kind: str  # add_column / widen_type / drop_not_null / drop_column / change_type / add_not_null
    path: str  # 列名。入れ子は 'address.city'
    current: str | None
    expected: str | None

    @property
    def safe(self) -> bool:
        return self.kind in SAFE


def parse_schema(schema: "str | T.StructType") -> T.StructType:
    """DDL 文字列（'id BIGINT NOT NULL, name STRING'）か StructType を StructType にする（DDL の解析には SparkSession が必要）。"""
    if isinstance(schema, T.StructType):
        return schema
    try:
        return T.StructType.fromDDL(schema)  # type: ignore[attr-defined]
    except AttributeError:  # PySpark 3.4 以前
        return T._parse_datatype_string(schema)  # type: ignore[return-value]


def is_widening(current: T.DataType, expected: T.DataType) -> bool:
    """データを失わずに広げられる型の変更か（整数の桁上げ・float → double・decimal の桁の拡大）。"""
    for i, t in enumerate(_INTEGRAL):
        if isinstance(current, t):
            return any(isinstance(expected, u) for u in _INTEGRAL[i + 1 :])
    if isinstance(current, T.FloatType):
        return isinstance(expected, T.DoubleType)
    if isinstance(current, T.DecimalType) and isinstance(expected, T.DecimalType):
        grows = expected.precision > current.precision or expected.scale > current.scale
        return grows and expected.scale >= current.scale and expected.precision - expected.scale >= current.precision - current.scale
    return False


def diff_schema(current: "str | T.StructType", expected: "str | T.StructType", *, _prefix: str = "") -> list[Change]:
    """current を expected にするために必要な変更の一覧。列の順序の違いは無視する。大文字と小文字は区別しない。"""
    cur, exp = parse_schema(current), parse_schema(expected)
    changes: list[Change] = []
    cur_by = {f.name.lower(): f for f in cur.fields}
    exp_by = {f.name.lower(): f for f in exp.fields}
    for f in exp.fields:
        path = f"{_prefix}{f.name}"
        c = cur_by.get(f.name.lower())
        if c is None:
            if not f.nullable:
                changes.append(Change("add_not_null", path, None, f"{f.dataType.simpleString()} NOT NULL"))  # 既存の行に入れる値がない
            else:
                changes.append(Change("add_column", path, None, f.dataType.simpleString()))
            continue
        if isinstance(c.dataType, T.StructType) and isinstance(f.dataType, T.StructType):
            changes += diff_schema(c.dataType, f.dataType, _prefix=f"{path}.")
        elif c.dataType != f.dataType:
            kind = "widen_type" if is_widening(c.dataType, f.dataType) else "change_type"
            changes.append(Change(kind, path, c.dataType.simpleString(), f.dataType.simpleString()))
        if c.nullable and not f.nullable:
            changes.append(Change("add_not_null", path, "NULL 可", "NOT NULL"))
        elif not c.nullable and f.nullable:
            changes.append(Change("drop_not_null", path, "NOT NULL", "NULL 可"))
    for f in cur.fields:
        if f.name.lower() not in exp_by:
            changes.append(Change("drop_column", f"{_prefix}{f.name}", f.dataType.simpleString(), None))
    return changes


def _table(table: str) -> str:
    if not isinstance(table, str) or not _NAME.match(table):
        raise SchemaError(f"表名が不正です（schema.table か catalog.schema.table）: {table!r}")
    return table


def _path(path: str) -> str:
    parts = path.split(".")
    for p in parts:
        if not _COL.match(p):
            raise SchemaError(f"列名が不正です: {path!r}")
    return ".".join(f"`{p}`" for p in parts)


def plan_changes(table: str, changes: Sequence[Change], *, allow_drop: bool = False) -> dict[str, Any]:
    """変更を ALTER TABLE 文にする。

    戻り値: {'statements': 実行する文, 'blocked': [{'change', 'reason'}]}。
    allow_drop=True なら、列の削除も文にする（列マッピングを有効にする文を先に入れる。古い読み取り側は読めなくなる）。
    型の変更と NOT NULL の追加は、常に止める（データの確認と、表の作り直しが必要）。
    """
    _table(table)
    statements: list[str] = []
    blocked: list[dict[str, Any]] = []
    adds = [c for c in changes if c.kind == "add_column"]
    if adds:
        statements.append(f"ALTER TABLE {table} ADD COLUMNS ({', '.join(f'{_path(c.path)} {c.expected}' for c in adds)})")
    widens = [c for c in changes if c.kind == "widen_type"]
    if widens:
        statements.append(f"ALTER TABLE {table} SET TBLPROPERTIES ('delta.enableTypeWidening' = 'true')")
        statements += [f"ALTER TABLE {table} ALTER COLUMN {_path(c.path)} TYPE {c.expected}" for c in widens]
    statements += [f"ALTER TABLE {table} ALTER COLUMN {_path(c.path)} DROP NOT NULL" for c in changes if c.kind == "drop_not_null"]
    drops = [c for c in changes if c.kind == "drop_column"]
    if drops and allow_drop:
        statements.append(f"ALTER TABLE {table} SET TBLPROPERTIES ('delta.columnMapping.mode' = 'name', 'delta.minReaderVersion' = '2', 'delta.minWriterVersion' = '5')")
        statements += [f"ALTER TABLE {table} DROP COLUMN {_path(c.path)}" for c in drops]
    else:
        blocked += [{"change": c, "reason": "列の削除はデータを失う。改名の場合は rename_column を使い、本当に削除する場合は allow_drop=True にする"} for c in drops]
    blocked += [{"change": c, "reason": f"{c.current} から {c.expected} への変更は、値を失うか失敗しうる。新しい列を追加して値を移すか、表を作り直す"} for c in changes if c.kind == "change_type"]
    for c in changes:
        if c.kind == "add_not_null":
            reason = "NOT NULL の列は追加できない（既存の行に入れる値がない）。NULL 可で追加して値を埋めてから制約を付ける" if c.current is None else "NULL の行がないことを確認してから、ALTER COLUMN ... SET NOT NULL を手動で実行する"
            blocked.append({"change": c, "reason": reason})
    return {"statements": statements, "blocked": blocked}


def apply_schema(spark: SparkSession, table: str, expected: "str | T.StructType", *, allow_drop: bool = False, dry_run: bool = False, strict: bool = True) -> dict[str, Any]:
    """表のスキーマを expected に近づける。

    strict=True（既定）: 止められた変更が 1 つでもあれば、何も実行せずに SchemaError（半端に適用しない）。
    strict=False: 安全な変更だけを実行し、止めた変更を 'blocked' で返す。
    戻り値: {'statements', 'blocked', 'executed'}。
    """
    plan = plan_changes(table, diff_schema(spark.table(_table(table)).schema, expected), allow_drop=allow_drop)
    result = {"statements": plan["statements"], "blocked": [{"kind": b["change"].kind, "path": b["change"].path, "reason": b["reason"]} for b in plan["blocked"]], "executed": False}
    if plan["blocked"] and strict:
        details = " / ".join(f"{b['path']}（{b['kind']}）: {b['reason']}" for b in result["blocked"])
        raise SchemaError(f"安全に適用できない変更があります: {details}")
    if not dry_run:
        for statement in plan["statements"]:
            spark.sql(statement)
        result["executed"] = True
    return result


def rename_column(spark: SparkSession, table: str, old: str, new: str) -> list[str]:
    """列の名前を変える（データは書き換えない）。列マッピングを有効にするので、古い読み取り側は読めなくなる。実行した文を返す。"""
    statements = [
        f"ALTER TABLE {_table(table)} SET TBLPROPERTIES ('delta.columnMapping.mode' = 'name', 'delta.minReaderVersion' = '2', 'delta.minWriterVersion' = '5')",
        f"ALTER TABLE {table} RENAME COLUMN {_path(old)} TO {_path(new).split('.')[-1]}",
    ]
    if new.lower() in [c.lower() for c in spark.table(table).columns]:
        raise SchemaError(f"列 {new} は既にあります")
    for statement in statements:
        spark.sql(statement)
    return statements


def check_contract(df: DataFrame, expected: "str | T.StructType", *, allow_extra: bool = True) -> list[str]:
    """DataFrame が取り決めたスキーマに合っているかを調べ、違反の一覧を返す（空なら合格）。

    列の不足・型の違いは違反。余分な列は allow_extra=False のときだけ違反。
    NOT NULL と取り決めた列に NULL があるかどうかは、ここでは調べない（dq_checks の not_null で検査する）。
    """
    problems: list[str] = []
    for c in diff_schema(df.schema, expected):
        if c.kind in ("add_column", "add_not_null") and c.current is None:
            problems.append(f"列がありません: {c.path}（{c.expected}）")
        elif c.kind in ("change_type", "widen_type"):
            problems.append(f"型が違います: {c.path} は {c.current}（取り決めは {c.expected}）")
        elif c.kind == "drop_column" and not allow_extra:
            problems.append(f"取り決めにない列があります: {c.path}（{c.current}）")
    return problems
