import datetime
from decimal import Decimal

import pytest

pytest.importorskip("pyspark")

from conftest import assert_df_equal  # noqa: E402
from spark_clean import drop_exact_duplicates, flatten_struct, safe_cast, snake_case_columns, to_jst_date, to_snake_case, trim_strings  # noqa: E402


def test_to_snake_case():
    cases = {"Order ID": "order_id", "totalAmountJPY": "total_amount_jpy", "HTTPStatus": "http_status", " customer-name ": "customer_name", "ｏｒｄｅｒ　ＩＤ": "order_id", "金額(税込)": "金額_税込", "2024_sales": "_2024_sales", "a__b..c": "a_b_c", "already_snake": "already_snake"}
    assert {k: to_snake_case(k) for k in cases} == cases
    for bad in ["", "  ", "()"]:
        with pytest.raises(ValueError):
            to_snake_case(bad)


def test_snake_case_columns_detects_collisions(spark):
    df = spark.createDataFrame([(1, 2)], "`Order ID` int, `totalAmount` int")
    assert snake_case_columns(df).columns == ["order_id", "total_amount"]
    with pytest.raises(ValueError, match="重複"):
        snake_case_columns(spark.createDataFrame([(1, 2)], "`Order ID` int, `order_id` int"))


def test_trim_strings_handles_fullwidth_space_and_empty(spark):
    df = spark.createDataFrame([("  a b  ", "　全角　", 1), ("", " \t\n", 2), (None, "x", 3)], "`a b` string, b string, n int")
    assert_df_equal(trim_strings(df), [("a b", "全角", 1), (None, None, 2), (None, "x", 3)])
    assert_df_equal(trim_strings(df, empty_to_null=False, columns=["b"]), [("  a b  ", "全角", 1), ("", "", 2), (None, "x", 3)])
    with pytest.raises(ValueError):
        trim_strings(df, columns=["missing"])


def test_safe_cast_records_failures_instead_of_silent_null(spark):
    df = spark.createDataFrame(
        [("1", "1,234", "2026-04-01 09:00:00", "2026-04-01"), ("x", "¥ 5,000", "not a time", "2026-02-30"), (None, None, None, None), (" 7 ", "1.5", "2026-04-01T00:00:00Z", "2026/04/01")],
        "id string, amount string, at string, d string",
    )
    out = safe_cast(df, {"id": "bigint", "amount": "decimal(12,0)", "at": "timestamp", "d": "date"})
    assert [f.dataType.simpleString() for f in out.schema.fields] == ["bigint", "decimal(12,0)", "timestamp", "date", "array<string>"]
    rows = {r["id"] if r["id"] is not None else r["amount"]: r for r in out.collect()}
    assert rows[1]["amount"] == Decimal("1234") and rows[1]["at"] == datetime.datetime(2026, 4, 1, 9) and rows[1]["_cast_errors"] == []
    assert rows[Decimal("5000")]["_cast_errors"] == ["id", "at", "d"]  # 'x'・不正な日時・実在しない日付
    assert rows[7]["amount"] == Decimal("2") and rows[7]["_cast_errors"] == ["d"]  # ' 7 ' は 7、2026/04/01 は date にならない
    none_row = [r for r in out.collect() if r["id"] is None and r["amount"] is None][0]
    assert none_row["_cast_errors"] == []  # 元から NULL はエラーにしない
    again = safe_cast(out, {"id": "int"})  # 2 回目は _cast_errors に追記する
    assert sorted(r["_cast_errors"] for r in again.collect()) == [[], [], ["d"], ["id", "at", "d"]]
    with pytest.raises(ValueError):
        safe_cast(df, {"missing": "int"})
    with pytest.raises(ValueError):
        safe_cast(df, {"id": "int); DROP TABLE x; --"})


def test_to_jst_date_crosses_midnight(spark):
    df = spark.createDataFrame([(datetime.datetime(2026, 3, 31, 15, 0),), (datetime.datetime(2026, 3, 31, 14, 59, 59),), (None,)], "at timestamp")
    assert_df_equal(to_jst_date(df, "at", "d"), [(datetime.date(2026, 4, 1),), (datetime.date(2026, 3, 31),), (None,)], columns=["d"])
    with pytest.raises(ValueError):
        to_jst_date(spark.createDataFrame([("x",)], "at string"), "at", "d")


def test_flatten_struct_and_duplicates(spark):
    df = spark.createDataFrame([(1, ("Tokyo", ("100", "0001")), [1, 2])], "id int, address struct<city:string, zip:struct<a:string, b:string>>, tags array<int>")
    flat = flatten_struct(df)
    assert flat.columns == ["id", "address_city", "address_zip_a", "address_zip_b", "tags"]
    assert_df_equal(flat, [(1, "Tokyo", "100", "0001", [1, 2])])
    assert flatten_struct(df, max_depth=1).columns == ["id", "address_city", "address_zip", "tags"]
    with pytest.raises(ValueError, match="重複"):
        flatten_struct(spark.createDataFrame([(1, (2,))], "a_b int, a struct<b:int>"))
    dup = spark.createDataFrame([(1, "a", "f1"), (1, "a", "f2"), (2, "a", "f1")], "id int, v string, _source_file string")
    assert drop_exact_duplicates(dup, ignore=["_source_file"]).count() == 2
    with pytest.raises(ValueError):
        drop_exact_duplicates(dup, ignore=dup.columns)
