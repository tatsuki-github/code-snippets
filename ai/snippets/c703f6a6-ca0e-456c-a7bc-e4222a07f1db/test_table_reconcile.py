import datetime
from decimal import Decimal

import pytest

pytest.importorskip("pyspark")

from table_reconcile import ReconcileError, column_profile, compare_profiles, profile_from_row, profile_query, reconcile, to_markdown  # noqa: E402

T = datetime.datetime
SCHEMA = "id int, name string, amount decimal(12,2), at timestamp, note string"


@pytest.fixture()
def pair(spark):
    source = spark.createDataFrame(
        [(1, "山田", Decimal("100.00"), T(2026, 4, 1, 9), "a"), (2, "佐藤  ", Decimal("200.00"), T(2026, 4, 1, 9), ""), (3, "鈴木", Decimal("300.00"), T(2026, 4, 1, 9), None), (4, "高橋", Decimal("400.00"), None, "x"), (5, "消えた", Decimal("1.00"), None, None)],
        SCHEMA,
    )
    target = spark.createDataFrame(
        [(1, "山田", Decimal("100.00"), T(2026, 4, 1, 9), "a"), (2, "佐藤", Decimal("200.004"), T(2026, 4, 1, 9, 0, 1), None), (3, "鈴木", Decimal("303.00"), T(2026, 4, 1, 9), None), (4, "高橋", Decimal("400.00"), T(2026, 4, 1, 9), "x"), (6, "増えた", Decimal("1.00"), None, None)],
        "id int, name string, amount decimal(12,3), at timestamp, note string",
    )
    return source, target


def test_strict_comparison_reports_every_difference(pair):
    r = reconcile(*pair, keys=["id"])
    assert (r["source_rows"], r["target_rows"], r["only_in_source"], r["only_in_target"], r["matched_rows"], r["mismatched_rows"]) == (5, 5, 1, 1, 4, 3)
    assert r["column_mismatches"] == {"name": 1, "amount": 2, "at": 2, "note": 1}
    assert r["passed"] is False and r["compared_columns"] == ["name", "amount", "at", "note"]
    kinds = sorted(s["kind"] for s in r["samples"])
    assert kinds == ["mismatch", "mismatch", "mismatch", "only_in_source", "only_in_target"]
    by_key = {s["key"]["id"]: s for s in r["samples"]}
    assert by_key[3]["columns"] == {"amount": {"source": Decimal("300.00"), "target": Decimal("303.000")}}
    assert by_key[4]["columns"] == {"at": {"source": None, "target": T(2026, 4, 1, 9)}}  # NULL と値は不一致
    assert by_key[5]["kind"] == "only_in_source" and by_key[6]["kind"] == "only_in_target"


def test_tolerance_and_string_normalisation(pair):
    r = reconcile(*pair, keys=["id"], tolerance={"amount": 0.005, "at": 1}, trim_strings=True, empty_as_null=True)
    assert r["column_mismatches"] == {"amount": 1, "at": 1} and r["mismatched_rows"] == 2  # 3 の金額と、4 の日時（NULL）は残る
    assert reconcile(*pair, keys=["id"], compare_cols=["name"], trim_strings=True)["column_mismatches"] == {}
    source, target = pair
    same = reconcile(source.filter("id = 1"), target.filter("id = 1"), keys=["id"])
    assert same["passed"] is True and same["samples"] == [] and same["matched_rows"] == 1  # decimal(12,2) と decimal(12,3) でも値が同じなら一致
    with pytest.raises(ReconcileError, match="数値か timestamp"):
        reconcile(*pair, keys=["id"], tolerance={"name": 1})
    with pytest.raises(ReconcileError):
        reconcile(*pair, keys=["id"], tolerance={"amount": -1})
    with pytest.raises(ReconcileError, match="比べない列"):
        reconcile(*pair, keys=["id"], compare_cols=["name"], tolerance={"amount": 1})


def test_duplicate_keys_composite_keys_and_schema_differences(spark):
    a = spark.createDataFrame([("s1", 1, 10, "x"), ("s1", 2, 20, "x"), ("s2", 1, 30, "x"), (None, 1, 40, "x")], "shop string, no int, v int, only_a string")
    b = spark.createDataFrame([("s1", 1, 10), ("s1", 2, 21), ("s2", 1, 30), (None, 1, 40)], "shop string, no int, v long")
    r = reconcile(a, b, keys=["shop", "no"])
    assert (r["matched_rows"], r["mismatched_rows"], r["only_in_source"], r["only_in_target"]) == (4, 1, 0, 0)  # NULL のキー同士も対応づける
    assert r["only_in_source_columns"] == ["only_a"] and r["compared_columns"] == ["v"]
    dup = reconcile(a.union(a.filter("no = 2")), b, keys=["shop", "no"])
    assert dup["duplicate_keys_source"] == 1 and dup["passed"] is False and "重複" in dup["note"] and dup["matched_rows"] == 0
    for kwargs in [dict(keys=[]), dict(keys=["missing"]), dict(keys=["shop"], compare_cols=["only_a"]), dict(keys=["shop", "no"], sample=-1), dict(keys=["shop; DROP"])]:
        with pytest.raises(ReconcileError):
            reconcile(a, b, **kwargs)


def test_profiles_can_be_compared_across_systems(spark, pair):
    source, _ = pair
    profile = column_profile(source, ["amount", "name", "at"])
    assert profile["_table"] == {"rows": 5}
    assert profile["amount"] == {"nulls": 0, "distinct": 5, "sum": Decimal("1001.000000"), "min": Decimal("1.00"), "max": Decimal("400.00")}
    assert profile["at"]["nulls"] == 2 and profile["at"]["distinct"] == 1 and profile["name"]["distinct"] == 5
    sql = profile_query("sales.orders", ["amount"], ["name"])
    assert sql.startswith("SELECT\n  COUNT(*) AS _rows,\n  SUM(CASE WHEN amount IS NULL THEN 1 ELSE 0 END) AS amount__nulls")
    assert "SUM(amount) AS amount__sum" in sql and "MIN(CAST(name AS VARCHAR(4000))) AS name__min" in sql and sql.endswith("FROM sales.orders")
    # 生成した SQL は Spark でも実行でき、column_profile と同じ結果になる
    source.createOrReplaceTempView("reconcile_src")
    row = spark.sql(profile_query("reconcile_src", ["amount"], ["name"]).replace("VARCHAR(4000)", "STRING")).collect()[0].asDict()
    assert compare_profiles(profile_from_row(row), column_profile(source, ["amount", "name"])) == []
    changed = profile_from_row({**row, "amount__sum": Decimal("1001.40"), "name__distinct": 4})
    assert compare_profiles(changed, column_profile(source, ["amount", "name"]), tolerance=0.5) == [{"column": "name", "metric": "distinct", "source": 4, "target": 5}]
    assert compare_profiles({"_table": {"rows": 1}, "a": {"nulls": 0}}, {"_table": {"rows": 2}}) == [{"column": "_table", "metric": "rows", "source": 1, "target": 2}, {"column": "a", "metric": "(列)", "source": "あり", "target": "なし"}]
    assert compare_profiles({"a": {"min": "A", "nulls": 0}}, {"a": {"min": "a", "nulls": 0}}, ignore=["min"]) == []
    for bad in [("t; DROP", ["a"], []), ("t", ["a b"], []), ("a.b.c.d", ["a"], [])]:
        with pytest.raises(ReconcileError):
            profile_query(*bad)


def test_markdown_report(pair):
    md = to_markdown(reconcile(*pair, keys=["id"]), title="受注 | 突合")
    assert md.startswith("# 受注 | 突合\n\n判定: **不一致**")
    assert "| 移行元だけにある行 | 1 |" in md and "| amount | 2 |" in md and "| 値が違う | id=3 | amount | 300.00 | 303.000 |" in md and "| 移行先だけ | id=6 | | | |" in md
    for block in md.split("\n\n"):
        rows = [line for line in block.split("\n") if line.startswith("|")]
        assert len({len(re_split(line)) for line in rows}) <= 1  # 表の列数がそろっている
    source, target = pair
    assert "判定: **一致**" in to_markdown(reconcile(source.filter("id = 1"), target.filter("id = 1"), keys=["id"]))


def re_split(line):
    import re

    return re.split(r"(?<!\\)\|", line)
