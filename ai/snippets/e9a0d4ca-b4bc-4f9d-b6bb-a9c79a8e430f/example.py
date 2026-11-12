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
