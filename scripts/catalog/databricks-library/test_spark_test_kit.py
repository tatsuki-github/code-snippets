"""conftest.py の使用例。このファイルを test_orders.py のような名前で conftest.py と同じフォルダに置き、`pytest` を実行する。"""
from pyspark.sql import functions as F

from conftest import assert_df_equal


def add_tax(df, rate: float = 0.1):
    """テスト対象の変換は、DataFrame を受け取って DataFrame を返す関数にする（ノートブックのセルに直接書かない）。"""
    return df.withColumn("total", (F.col("amount") * (1 + rate)).cast("bigint"))


def test_add_tax(spark):
    df = spark.createDataFrame([(1, 1000), (2, None)], "id int, amount bigint")
    assert_df_equal(add_tax(df), [(1, 1000, 1100), (2, None, None)])


def test_write_and_read_delta(spark, schema):
    spark.createDataFrame([(1, "a")], "id int, name string").write.format("delta").saveAsTable(f"{schema}.items")
    spark.sql(f"UPDATE {schema}.items SET name = 'b' WHERE id = 1")  # Delta なので UPDATE / MERGE も試せる
    assert_df_equal(spark.table(f"{schema}.items"), [(1, "b")])


def test_assert_df_equal_reports_differences(spark):
    import pytest

    df = spark.createDataFrame([(1, "a"), (2, None)], "id int, name string")
    assert_df_equal(df, [(2, None), (1, "a")])  # 順不同
    assert_df_equal(df, spark.createDataFrame([(2, None), (1, "a")], "id int, name string"))
    assert_df_equal(df, [(1,), (2,)], columns=["id"])
    with pytest.raises(AssertionError, match="行が違います"):
        assert_df_equal(df, [(1, "a"), (2, "x")])
    with pytest.raises(AssertionError, match="型が違います"):
        assert_df_equal(df, spark.createDataFrame([(1, "a"), (2, None)], "id bigint, name string"))
    with pytest.raises(AssertionError, match="列がありません"):
        assert_df_equal(df, [(1,)], columns=["missing"])


def test_session_settings_match_databricks_defaults(spark, schema):
    import pytest

    assert spark.conf.get("spark.sql.session.timeZone") == "UTC"
    assert spark.sql(f"SHOW TABLES IN {schema}").count() == 0
    with pytest.raises(Exception):  # ANSI モード: 不正なキャストは NULL にならず例外
        spark.sql("SELECT CAST('abc' AS INT)").collect()
