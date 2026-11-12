import datetime

import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from conftest import assert_df_equal  # noqa: E402
from delta_merge import MergeError, check_keys, dedupe_latest, scd2_as_of, scd2_merge, upsert  # noqa: E402

T = datetime.datetime


def version(spark, table):
    return spark.sql(f"DESCRIBE HISTORY {table}").agg({"version": "max"}).collect()[0][0]


def test_dedupe_latest_is_deterministic(spark):
    df = spark.createDataFrame([(1, "a", 1), (1, "b", 3), (1, "c", 2), (2, "x", None), (2, "y", 5), (3, "p", 7), (3, "q", 7)], "id int, v string, seq int")
    assert_df_equal(dedupe_latest(df, ["id"], "seq"), [(1, "b", 3), (2, "y", 5), (3, "p", 7)])  # NULL は最後、同順位は値で決める
    assert_df_equal(dedupe_latest(df, ["id"], ["seq"], descending=False), [(1, "a", 1), (2, "y", 5), (3, "p", 7)])
    for _ in range(3):
        assert dedupe_latest(df.repartition(3), ["id"], "seq").filter("id = 3").collect()[0]["v"] == "p"
    with pytest.raises(MergeError):
        dedupe_latest(df, ["missing"], "seq")
    with pytest.raises(MergeError):
        dedupe_latest(df, [], "seq")


def test_check_keys_rejects_null_and_duplicate_keys(spark):
    check_keys(spark.createDataFrame([(1, "a"), (2, "a")], "id int, k string"), ["id"])
    with pytest.raises(MergeError, match="NULL"):
        check_keys(spark.createDataFrame([(1, "a"), (None, "a")], "id int, k string"), ["id", "k"])
    with pytest.raises(MergeError, match="重複"):
        check_keys(spark.createDataFrame([(1, "a"), (1, "a"), (1, "b")], "id int, k string"), ["id", "k"])


def test_upsert_insert_update_delete_and_idempotent(spark, schema):
    target = f"{schema}.orders"
    first = spark.createDataFrame([(1, "new", 100, "I", 1), (2, "new", 200, "I", 1), (3, "new", 300, "I", 1), (9, "gone", 0, "D", 1)], "id int, status string, amount int, op string, seq int")
    kw = dict(keys=["id"], order_by="seq", delete_when="op = 'D'", drop_cols=["op"])
    assert upsert(spark, first, target, **kw) == {"inserted": 3, "updated": 0, "deleted": 0}  # 表を作る。削除の行は入れない
    assert spark.table(target).columns == ["id", "status", "amount", "seq"]

    changes = spark.createDataFrame(
        [(1, "paid", 100, "U", 2), (1, "shipped", 100, "U", 3), (2, "new", 200, "U", 2), (3, "x", 0, "D", 2), (4, "new", 400, "I", 2), (5, "tmp", 1, "I", 2), (5, "tmp", 1, "D", 3), (8, "never", 0, "D", 2)],
        "id int, status string, amount int, op string, seq int",
    )
    kw2 = {**kw, "ignore_changes_in": ["seq"]}
    assert upsert(spark, changes, target, **kw2) == {"inserted": 1, "updated": 1, "deleted": 1}
    # 1: 最新の変更だけ / 2: seq 以外は同じなので更新しない / 3: 削除 / 4: 追加 / 5: 追加後に削除されたので入れない / 8: 元からないので何もしない
    assert_df_equal(spark.table(target), [(1, "shipped", 100, 3), (2, "new", 200, 1), (4, "new", 400, 2)])

    before = version(spark, target)
    assert upsert(spark, changes, target, **kw2) == {"inserted": 0, "updated": 0, "deleted": 0}  # 再実行しても変わらない
    assert_df_equal(spark.table(target), [(1, "shipped", 100, 3), (2, "new", 200, 1), (4, "new", 400, 2)])
    assert version(spark, target) <= before + 1


def test_upsert_null_safe_change_detection(spark, schema):
    target = f"{schema}.t"
    upsert(spark, spark.createDataFrame([(1, None), (2, "a"), (3, None)], "id int, v string"), target, keys=["id"])
    assert upsert(spark, spark.createDataFrame([(1, "x"), (2, None), (3, None)], "id int, v string"), target, keys=["id"]) == {"inserted": 0, "updated": 2, "deleted": 0}
    assert_df_equal(spark.table(target), [(1, "x"), (2, None), (3, None)])


def test_upsert_rejects_unsafe_input(spark, schema):
    target = f"{schema}.t"
    base = spark.createDataFrame([(1, "a")], "id int, v string")
    upsert(spark, base, target, keys=["id"])
    with pytest.raises(MergeError, match="重複"):
        upsert(spark, spark.createDataFrame([(2, "a"), (2, "b")], "id int, v string"), target, keys=["id"])
    with pytest.raises(MergeError, match="NULL"):
        upsert(spark, spark.createDataFrame([(None, "a")], "id int, v string"), target, keys=["id"])
    with pytest.raises(MergeError, match="表 .* にない列"):
        upsert(spark, spark.createDataFrame([(2, "a", 1)], "id int, v string, extra int"), target, keys=["id"])
    with pytest.raises(MergeError):
        upsert(spark, base, f"{schema}.missing", keys=["id"], create_if_missing=False)
    with pytest.raises(MergeError):
        upsert(spark, base, target, keys=["nope"])
    with pytest.raises(MergeError):
        upsert(spark, base, target, keys=["id"], delete_when=" ")
    assert_df_equal(spark.table(target), [(1, "a")])  # 失敗しても表は変わらない


def test_upsert_composite_key_and_partition(spark, schema):
    target = f"{schema}.daily"
    rows = [("2026-04-01", "a", 1), ("2026-04-01", "b", 2), ("2026-04-02", "a", 3)]
    upsert(spark, spark.createDataFrame(rows, "d string, shop string, n int"), target, keys=["d", "shop"], partition_by=["d"])
    assert spark.sql(f"DESCRIBE DETAIL {target}").collect()[0]["partitionColumns"] == ["d"]
    assert upsert(spark, spark.createDataFrame([("2026-04-01", "a", 10), ("2026-04-03", "a", 4)], "d string, shop string, n int"), target, keys=["d", "shop"]) == {"inserted": 1, "updated": 1, "deleted": 0}
    assert_df_equal(spark.table(target), [("2026-04-01", "a", 10), ("2026-04-01", "b", 2), ("2026-04-02", "a", 3), ("2026-04-03", "a", 4)])


SCHEMA = "id int, name string, rank string, updated_at timestamp"


def history(spark, target):
    rows = [(r["id"], r["name"], r["rank"], r["valid_from"], r["valid_to"], r["is_current"]) for r in spark.table(target).collect()]
    return sorted(rows, key=lambda r: (r[0], r[3]))


def test_scd2_new_changed_unchanged_stale_and_idempotent(spark, schema):
    target = f"{schema}.customers"
    day1 = spark.createDataFrame([(1, "山田", "A", T(2026, 4, 1)), (2, "佐藤", "B", T(2026, 4, 1)), (3, "鈴木", None, T(2026, 4, 1))], SCHEMA)
    kw = dict(keys=["id"], effective_col="updated_at")
    assert scd2_merge(spark, day1, target, **kw) == {"inserted_new": 3, "changed": 0, "closed_missing": 0, "skipped_stale": 0, "unchanged": 0}
    assert spark.table(target).columns == ["id", "name", "rank", "valid_from", "valid_to", "is_current", "row_hash"]

    day2 = spark.createDataFrame(
        [(1, "山田", "S", T(2026, 4, 2)), (1, "山田", "A+", T(2026, 4, 1, 12)), (2, "佐藤", "B", T(2026, 4, 2)), (3, "鈴木", "", T(2026, 4, 2)), (4, "高橋", "C", T(2026, 4, 2)), (2, "佐藤(旧)", "Z", T(2026, 3, 1))],
        SCHEMA,
    )
    # 1: 変更（同じ回の途中の変更 A+ は最新の S にまとめる）/ 2: 値は同じで日時だけ新しい → 変更なし（古い日時の行は最新ではないので使わない）
    # 3: NULL → 空文字は変更 / 4: 新規
    assert scd2_merge(spark, day2, target, **kw) == {"inserted_new": 1, "changed": 2, "closed_missing": 0, "skipped_stale": 0, "unchanged": 1}
    expected = [
        (1, "山田", "A", T(2026, 4, 1), T(2026, 4, 2), False),
        (1, "山田", "S", T(2026, 4, 2), None, True),
        (2, "佐藤", "B", T(2026, 4, 1), None, True),
        (3, "鈴木", None, T(2026, 4, 1), T(2026, 4, 2), False),
        (3, "鈴木", "", T(2026, 4, 2), None, True),
        (4, "高橋", "C", T(2026, 4, 2), None, True),
    ]
    assert history(spark, target) == expected
    assert scd2_merge(spark, day2, target, **kw) == {"inserted_new": 0, "changed": 0, "closed_missing": 0, "skipped_stale": 0, "unchanged": 4}  # 再実行
    assert history(spark, target) == expected

    late = spark.createDataFrame([(1, "山田", "B", T(2026, 4, 1, 6)), (4, "高橋", "D", T(2026, 4, 2))], SCHEMA)  # 現在の版以前の日時
    assert scd2_merge(spark, late, target, **kw)["skipped_stale"] == 2
    assert history(spark, target) == expected
    # キーごとに「現在の版」は 1 つだけ、期間は連続する
    assert spark.table(target).filter("is_current").groupBy("id").count().filter("count != 1").count() == 0
    assert spark.sql(f"SELECT 1 FROM {target} a JOIN {target} b ON a.id = b.id AND a.valid_from < b.valid_from AND (a.valid_to IS NULL OR a.valid_to > b.valid_from)").count() == 0


def test_scd2_tracked_cols_snapshot_and_as_of(spark, schema):
    target = f"{schema}.customers"
    kw = dict(keys=["id"], effective_col="updated_at", tracked_cols=["rank"])
    scd2_merge(spark, spark.createDataFrame([(1, "山田", "A", T(2026, 4, 1)), (2, "佐藤", "B", T(2026, 4, 1))], SCHEMA), target, **kw)
    # name だけの変更は履歴にしない。2 は全件に含まれないので閉じる
    day2 = spark.createDataFrame([(1, "山田(改)", "A", T(2026, 4, 2)), (3, "鈴木", "C", T(2026, 4, 2))], SCHEMA)
    assert scd2_merge(spark, day2, target, snapshot=True, as_of="2026-04-02 00:00:00", **kw) == {"inserted_new": 1, "changed": 0, "closed_missing": 1, "skipped_stale": 0, "unchanged": 1}
    assert history(spark, target) == [(1, "山田", "A", T(2026, 4, 1), None, True), (2, "佐藤", "B", T(2026, 4, 1), T(2026, 4, 2), False), (3, "鈴木", "C", T(2026, 4, 2), None, True)]
    # 閉じた顧客が戻ってきたら、新しい版として追加する
    day3 = spark.createDataFrame([(1, "山田", "A", T(2026, 4, 3)), (2, "佐藤", "B", T(2026, 4, 3)), (3, "鈴木", "C", T(2026, 4, 3))], SCHEMA)
    assert scd2_merge(spark, day3, target, snapshot=True, as_of="2026-04-03 00:00:00", **kw)["inserted_new"] == 1
    table = spark.table(target)
    assert_df_equal(scd2_as_of(table, "2026-04-01 12:00:00"), [(1,), (2,)], columns=["id"])
    assert_df_equal(scd2_as_of(table, "2026-04-02 12:00:00"), [(1,), (3,)], columns=["id"])
    assert_df_equal(scd2_as_of(table, "2026-04-03 00:00:00"), [(1,), (2,), (3,)], columns=["id"])
    assert_df_equal(scd2_as_of(table, "2026-03-31 00:00:00"), [], columns=["id"])


def test_scd2_rejects_unsafe_input(spark, schema):
    target = f"{schema}.customers"
    ok = spark.createDataFrame([(1, "山田", "A", T(2026, 4, 1))], SCHEMA)
    kw = dict(keys=["id"], effective_col="updated_at")
    scd2_merge(spark, ok, target, **kw)
    with pytest.raises(MergeError, match="NULL"):
        scd2_merge(spark, spark.createDataFrame([(None, "x", "A", T(2026, 4, 1))], SCHEMA), target, **kw)
    with pytest.raises(MergeError, match="NULL"):
        scd2_merge(spark, spark.createDataFrame([(2, "x", "A", None)], SCHEMA), target, **kw)
    with pytest.raises(MergeError, match="as_of"):
        scd2_merge(spark, ok, target, snapshot=True, **kw)
    with pytest.raises(MergeError, match="予約"):
        scd2_merge(spark, ok.withColumn("is_current", ok.id > 0), target, **kw)
    with pytest.raises(MergeError, match="列が入力と合いません"):
        scd2_merge(spark, ok.withColumn("extra", ok.id), target, **kw)
    with pytest.raises(MergeError):
        scd2_merge(spark, ok, target, keys=["id"], effective_col="updated_at", tracked_cols=["id"])
    with pytest.raises(MergeError, match="valid_from 以前"):
        scd2_merge(spark, spark.createDataFrame([], SCHEMA), target, snapshot=True, as_of="2026-03-01 00:00:00", **kw)
    assert history(spark, target) == [(1, "山田", "A", T(2026, 4, 1), None, True)]
