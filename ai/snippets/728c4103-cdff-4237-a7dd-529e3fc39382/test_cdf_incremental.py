import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from pyspark.sql import functions as F  # noqa: E402

from cdf_incremental import CdfError, CdfGapError, aggregate_deltas, apply_aggregate_deltas, enable_cdf, full_refresh_aggregate, get_checkpoint, latest_version, net_changes, propagate, read_changes, refresh_aggregate, set_checkpoint  # noqa: E402
from conftest import assert_df_equal  # noqa: E402

GROUP, MEASURES = ["d", "shop"], {"amount": "amount", "orders": "1"}


@pytest.fixture()
def src(spark, schema):
    table = f"{schema}.orders"
    spark.sql(f"CREATE TABLE {table} (id INT, d STRING, shop STRING, amount BIGINT) USING delta TBLPROPERTIES (delta.enableChangeDataFeed = true)")
    spark.sql(f"INSERT INTO {table} VALUES (1, '04-01', 'a', 100), (2, '04-01', 'a', 200), (3, '04-01', 'b', 300)")  # 版 1
    return table


def expected_aggregate(spark, table):
    return [(r["d"], r["shop"], r["amount"], r["orders"]) for r in spark.table(table).groupBy("d", "shop").agg(F.sum("amount").alias("amount"), F.count(F.lit(1)).alias("orders")).collect()]


def test_net_changes_collapses_a_range_to_the_final_state_per_key(spark, src):
    spark.sql(f"UPDATE {src} SET amount = 150 WHERE id = 1")  # 2
    spark.sql(f"UPDATE {src} SET amount = 175, shop = 'b' WHERE id = 1")  # 3
    spark.sql(f"DELETE FROM {src} WHERE id = 2")  # 4
    spark.sql(f"INSERT INTO {src} VALUES (4, '04-02', 'a', 400), (5, '04-02', 'a', 500)")  # 5
    spark.sql(f"DELETE FROM {src} WHERE id = 5")  # 6: 期間内に追加して削除
    spark.sql(f"DELETE FROM {src} WHERE id = 3")  # 7
    spark.sql(f"INSERT INTO {src} VALUES (3, '04-03', 'c', 333)")  # 8: 削除後に再登録
    net = net_changes(read_changes(spark, src, 2), ["id"])
    assert_df_equal(net, [(1, "04-01", "b", 175, 3, "upsert"), (2, "04-01", "a", 200, 4, "delete"), (3, "04-03", "c", 333, 8, "upsert"), (4, "04-02", "a", 400, 5, "upsert"), (5, "04-02", "a", 500, 6, "delete")])
    assert net_changes(read_changes(spark, src, 2, 3), ["id"]).count() == 1  # 範囲を区切れる
    with pytest.raises(CdfError):
        net_changes(spark.table(src), ["id"])
    with pytest.raises(CdfError):
        net_changes(read_changes(spark, src, 2), ["missing"])


def test_propagate_applies_only_changes_and_is_resumable(spark, schema, src):
    target, state = f"{schema}.search", f"{schema}.state"
    kw = dict(keys=["id"], consumer="search", state_table=state, transform=lambda df: df.withColumn("amount_x2", F.col("amount") * 2))
    assert propagate(spark, src, target, **kw) == {"status": "applied", "from": 0, "to": 1, "upserted": 3, "deleted": 0}
    assert propagate(spark, src, target, **kw) == {"status": "up_to_date", "from": 2, "to": 1, "upserted": 0, "deleted": 0}
    spark.sql(f"UPDATE {src} SET amount = 150 WHERE id = 1")
    spark.sql(f"DELETE FROM {src} WHERE id = 2")
    spark.sql(f"INSERT INTO {src} VALUES (4, '04-02', 'a', 400)")
    spark.sql(f"UPDATE {src} SET shop = shop WHERE id = 3")  # 値が変わらない更新
    before = latest_version(spark, target)
    assert propagate(spark, src, target, **kw) == {"status": "applied", "from": 2, "to": 5, "upserted": 2, "deleted": 1}
    assert_df_equal(spark.table(target), [(1, "04-01", "a", 150, 300), (3, "04-01", "b", 300, 600), (4, "04-02", "a", 400, 800)])
    assert latest_version(spark, target) == before + 1
    # 処理済みの版の記録に失敗して、同じ範囲をもう一度流しても結果は変わらない
    spark.sql(f"UPDATE {state} SET version = 1 WHERE consumer = 'search'")
    assert propagate(spark, src, target, **kw) == {"status": "applied", "from": 2, "to": 5, "upserted": 0, "deleted": 0}
    assert spark.table(target).count() == 3
    # 利用側ごとに進み具合を持つ
    assert get_checkpoint(spark, state, "search", src) == 5 and get_checkpoint(spark, state, "other", src) is None
    set_checkpoint(spark, state, "search", src, 3)  # 後戻りはしない
    assert get_checkpoint(spark, state, "search", src) == 5
    with pytest.raises(CdfError):
        propagate(spark, src, target, keys=["id"], consumer="bad name!", state_table=state)
    with pytest.raises(CdfError, match="_op"):
        propagate(spark, src, target, keys=["id"], consumer="c2", state_table=state, transform=lambda df: df.drop("_op"))
    with pytest.raises(CdfError, match="にない列"):
        propagate(spark, src, target, keys=["id"], consumer="c3", state_table=state, transform=lambda df: df.withColumn("zzz", F.lit(1)))


def test_incremental_aggregate_equals_full_recompute(spark, schema, src):
    target, state = f"{schema}.daily", f"{schema}.state"
    kw = dict(consumer="daily", state_table=state)
    assert full_refresh_aggregate(spark, src, target, GROUP, MEASURES, **kw) == {"status": "rebuilt", "from": 0, "to": 1}
    statements = [
        f"UPDATE {src} SET amount = 150 WHERE id = 1",  # 金額の変更
        f"UPDATE {src} SET shop = 'b' WHERE id = 2",  # グループの移動（a から引いて b に足す）
        f"DELETE FROM {src} WHERE id = 3",
        f"INSERT INTO {src} VALUES (4, '04-02', 'a', 400), (5, '04-02', 'a', NULL)",  # NULL の金額は 0 として扱う
        f"UPDATE {src} SET amount = amount WHERE id = 4",  # 変わらない更新（増減ゼロ）
    ]
    for i, statement in enumerate(statements):
        spark.sql(statement)
        if i % 2 == 1:  # 2 つの変更をまとめて反映する回と、1 つずつの回を混ぜる
            assert refresh_aggregate(spark, src, target, GROUP, MEASURES, **kw)["status"] == "applied"
    refresh_aggregate(spark, src, target, GROUP, MEASURES, **kw)
    got = sorted((r["d"], r["shop"], r["amount"], r["orders"]) for r in spark.table(target).filter("orders <> 0").collect())
    assert got == sorted(expected_aggregate(spark, src)) == [("04-01", "a", 150, 1), ("04-01", "b", 200, 1), ("04-02", "a", 400, 2)]
    assert refresh_aggregate(spark, src, target, GROUP, MEASURES, **kw)["status"] == "up_to_date"


def test_aggregate_deltas_are_applied_exactly_once(spark, schema, src):
    target, state = f"{schema}.daily", f"{schema}.state"
    full_refresh_aggregate(spark, src, target, GROUP, MEASURES, consumer="daily", state_table=state)
    spark.sql(f"INSERT INTO {src} VALUES (9, '04-01', 'a', 1000)")
    end = latest_version(spark, src)
    deltas = aggregate_deltas(read_changes(spark, src, 2, end), GROUP, MEASURES)
    assert_df_equal(deltas, [("04-01", "a", 1000, 1)])
    for _ in range(3):  # 同じ版の範囲を何度流しても、1 回だけ足される（記録の前に失敗して再実行した場合）
        apply_aggregate_deltas(spark, deltas, target, GROUP, list(MEASURES), consumer="daily", version=end)
    assert_df_equal(spark.table(target), [("04-01", "a", 1300, 3), ("04-01", "b", 300, 1)])
    # 別の利用側は、別に数える
    apply_aggregate_deltas(spark, deltas, target, GROUP, list(MEASURES), consumer="other", version=end)
    assert spark.table(target).filter("shop = 'a'").collect()[0]["amount"] == 2300
    with pytest.raises(CdfError):
        apply_aggregate_deltas(spark, deltas, f"{schema}.missing", GROUP, list(MEASURES), consumer="daily", version=end)
    with pytest.raises(CdfError):
        aggregate_deltas(read_changes(spark, src, 1), [], MEASURES)
    with pytest.raises(CdfError):
        aggregate_deltas(read_changes(spark, src, 1), ["d; DROP"], MEASURES)


def test_gap_is_reported_so_the_caller_can_rebuild(spark, schema):
    table, target, state = f"{schema}.plain", f"{schema}.daily", f"{schema}.state"
    spark.sql(f"CREATE TABLE {table} (id INT, d STRING, shop STRING, amount BIGINT) USING delta")  # フィードなし
    spark.sql(f"INSERT INTO {table} VALUES (1, '04-01', 'a', 100)")
    with pytest.raises(CdfGapError, match="全件を作り直す"):
        read_changes(spark, table, 0).count()
    enable_cdf(spark, table)  # 版 2 で有効にする
    spark.sql(f"INSERT INTO {table} VALUES (2, '04-01', 'a', 50)")  # 版 3
    with pytest.raises(CdfGapError):
        refresh_aggregate(spark, table, target, GROUP, MEASURES, consumer="daily", state_table=state)  # 版 0 からは読めない
    assert full_refresh_aggregate(spark, table, target, GROUP, MEASURES, consumer="daily", state_table=state)["to"] == 3
    spark.sql(f"INSERT INTO {table} VALUES (3, '04-01', 'a', 25)")
    assert refresh_aggregate(spark, table, target, GROUP, MEASURES, consumer="daily", state_table=state) == {"status": "applied", "from": 4, "to": 4}
    assert_df_equal(spark.table(target), [("04-01", "a", 175, 3)])
    with pytest.raises(CdfError, match="より後"):
        read_changes(spark, table, 99)
