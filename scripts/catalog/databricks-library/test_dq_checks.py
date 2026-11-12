import pytest

pytest.importorskip("pyspark")

from conftest import assert_df_equal  # noqa: E402
from dq_checks import DataQualityError, Rule, apply_rules, between, enforce, expr, in_set, matches, not_blank, not_null, split, summarize, to_dlt_expectations, unique  # noqa: E402

RULES = [
    not_null("id"),
    unique(["id"]),
    between("amount", low=0, high=1000),
    in_set("status", ["new", "paid"]),
    matches("zip", r"\d{3}-?\d{4}", severity="warn"),
    expr("ship_after_order", "shipped IS NULL OR shipped >= ordered"),
]


@pytest.fixture()
def orders(spark):
    return spark.createDataFrame(
        [
            (1, 100, "new", "860-0001", "2026-04-01", "2026-04-02"),  # 合格
            (2, None, "paid", "8600001", "2026-04-01", None),  # amount が NULL → 範囲の検査は不合格
            (3, -5, "x", "abc", "2026-04-02", "2026-04-01"),  # 範囲・状態・出荷日が不合格、郵便番号は警告
            (4, 10, "new", None, "2026-04-01", None),  # 郵便番号が NULL → 警告
            (5, 10, "new", "860-0001", "2026-04-01", None),  # id の重複（2 行とも不合格）
            (5, 20, "paid", "860-0001", "2026-04-01", None),
            (None, 10, "new", "860-0001", "2026-04-01", None),  # id が NULL
        ],
        "id int, amount int, status string, zip string, ordered string, shipped string",
    )


def test_failed_rules_are_recorded_per_row_and_null_fails(orders):
    checked = apply_rules(orders, RULES)
    got = {(r["id"], r["amount"]): (sorted(r["_dq_failed"]), sorted(r["_dq_warnings"])) for r in checked.collect()}
    assert got == {
        (1, 100): ([], []),
        (2, None): (["amount_in_range"], []),
        (3, -5): (["amount_in_range", "ship_after_order", "status_in_set"], ["zip_matches"]),
        (4, 10): ([], ["zip_matches"]),
        (5, 10): (["id_unique"], []),
        (5, 20): (["id_unique"], []),
        (None, 10): (["id_not_null"], []),
    }
    assert checked.columns == orders.columns + ["_dq_failed", "_dq_warnings"]  # 作業用の列を残さない


def test_split_and_summary(orders):
    checked = apply_rules(orders, RULES)
    valid, quarantine = split(checked)
    assert_df_equal(valid, [(1,), (4,)], columns=["id"])
    assert "_dq_failed" not in valid.columns and "_dq_warnings" in valid.columns
    assert quarantine.count() == 5
    summary = {s["rule"]: (s["failed"], s["total"], s["severity"]) for s in summarize(checked, RULES)}
    assert summary == {"id_not_null": (1, 7, "error"), "id_unique": (2, 7, "error"), "amount_in_range": (2, 7, "error"), "status_in_set": (1, 7, "error"), "zip_matches": (2, 7, "warn"), "ship_after_order": (1, 7, "error")}


def test_enforce_thresholds(orders):
    summary = summarize(apply_rules(orders, RULES), RULES)
    with pytest.raises(DataQualityError) as e:
        enforce(summary, max_error_ratio=0.2)
    assert "id_unique" in str(e.value) and "id_not_null" not in str(e.value)  # 2/7 は超過、1/7 は範囲内
    assert e.value.summary == summary
    enforce(summary, max_error_ratio=0.3)
    with pytest.raises(DataQualityError, match="zip_matches"):
        enforce(summary, max_error_ratio=1, max_warn_ratio=0.1)
    with pytest.raises(ValueError):
        enforce(summary, max_error_ratio=1.5)


def test_empty_input_fails_by_default(spark):
    empty = spark.createDataFrame([], "id int")
    rules = [not_null("id")]
    summary = summarize(apply_rules(empty, rules), rules)
    assert summary == [{"rule": "id_not_null", "severity": "error", "failed": 0, "total": 0, "ratio": 0.0}]
    with pytest.raises(DataQualityError, match="行数が 0 件"):
        enforce(summary)
    enforce(summary, min_rows=0)


def test_rule_builders_escape_and_validate(spark):
    df = spark.createDataFrame([("it's",), ("a\\b",), ("  ",), (None,)], "v string")
    checked = apply_rules(df, [in_set("v", ["it's", "a\\b"]), not_blank("v", severity="warn")])
    assert {r["v"]: (r["_dq_failed"], r["_dq_warnings"]) for r in checked.collect()} == {"it's": ([], []), "a\\b": ([], []), "  ": (["v_in_set"], ["v_not_blank"]), None: (["v_in_set"], ["v_not_blank"])}
    for bad in [lambda: not_null("a b"), lambda: not_null("a`; DROP"), lambda: in_set("v", []), lambda: between("v"), lambda: matches("v", "("), lambda: unique([]), lambda: Rule("bad name", "1=1"), lambda: Rule("x", " "), lambda: Rule("x", "1=1", "fatal"), lambda: in_set("v", [float("nan")]), lambda: in_set("v", [object()])]:
        with pytest.raises((ValueError, Exception)):
            bad()
    with pytest.raises(ValueError, match="重複"):
        apply_rules(df, [not_null("v"), not_null("v")])
    with pytest.raises(ValueError, match="既にあります"):
        apply_rules(checked, [not_null("v")])
    assert apply_rules(df, []).filter("size(_dq_failed) > 0").count() == 0


def test_unique_on_multiple_columns_and_dlt_expectations(spark):
    df = spark.createDataFrame([("a", 1), ("a", 2), ("b", 1), ("b", 1)], "k string, n int")
    checked = apply_rules(df, [unique(["k", "n"], name="pk")])
    assert sorted((r["k"], r["n"], r["_dq_failed"]) for r in checked.collect()) == [("a", 1, []), ("a", 2, []), ("b", 1, ["pk"]), ("b", 1, ["pk"])]
    assert to_dlt_expectations(RULES, severity="error") == {
        "id_not_null": "coalesce((`id` IS NOT NULL), false)",
        "amount_in_range": "coalesce((`amount` >= 0 AND `amount` <= 1000), false)",
        "status_in_set": "coalesce((`status` IN ('new', 'paid')), false)",
        "ship_after_order": "coalesce((shipped IS NULL OR shipped >= ordered), false)",
    }
    # 生成した条件は、そのまま Spark の式として評価できる
    for condition in to_dlt_expectations(RULES).values():
        spark.createDataFrame([(1, 1, "new", "860-0001", "a", "b")], "id int, amount int, status string, zip string, ordered string, shipped string").selectExpr(condition).collect()
