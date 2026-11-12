import datetime

import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from scd2_history import HistoryError, apply_events, check_history  # noqa: E402

T = datetime.datetime
SCHEMA = "id int, name string, rank string, op string, at timestamp, seq int"
KW = dict(keys=["id"], effective_col="at", delete_when="op = 'D'", sequence_col="seq", drop_cols=["op", "seq"])


def history(spark, target, key=None):
    rows = [(r["id"], r["name"], r["rank"], r["valid_from"], r["valid_to"], r["is_current"]) for r in spark.table(target).collect() if key is None or r["id"] == key]
    return sorted(rows, key=lambda r: (r[0], r[3]))


def ok(spark, target):
    assert check_history(spark.table(target), ["id"]) == {"overlaps": 0, "multiple_current": 0, "inverted": 0, "flag_mismatch": 0}


def test_multiple_changes_per_key_in_one_batch_keep_every_version(spark, schema):
    target = f"{schema}.c"
    events = spark.createDataFrame(
        [(1, "山田", "C", "U", T(2026, 4, 3), 3), (1, "山田", "A", "I", T(2026, 4, 1), 1), (1, "山田", "B", "U", T(2026, 4, 2), 2), (2, "佐藤", "A", "I", T(2026, 4, 1), 1), (2, "佐藤", "A", "U", T(2026, 4, 2), 2)],
        SCHEMA,
    )
    assert apply_events(spark, events, target, **KW) == {"keys": 2, "inserted": 4, "updated": 0, "deleted": 0}
    assert history(spark, target) == [
        (1, "山田", "A", T(2026, 4, 1), T(2026, 4, 2), False),
        (1, "山田", "B", T(2026, 4, 2), T(2026, 4, 3), False),
        (1, "山田", "C", T(2026, 4, 3), None, True),
        (2, "佐藤", "A", T(2026, 4, 1), None, True),  # 値が変わらない変更では版を増やさない
    ]
    assert spark.table(target).columns == ["id", "name", "rank", "valid_from", "valid_to", "is_current", "row_hash"]
    ok(spark, target)
    assert apply_events(spark, events, target, **KW) == {"keys": 2, "inserted": 0, "updated": 0, "deleted": 0}  # 再実行


def test_late_arriving_change_is_inserted_into_the_middle(spark, schema):
    target = f"{schema}.c"
    apply_events(spark, spark.createDataFrame([(1, "山田", "A", "I", T(2026, 4, 1), 1), (1, "山田", "C", "U", T(2026, 4, 10), 3)], SCHEMA), target, **KW)
    # 4/5 の変更が後から届く → A の版を 4/5 で閉じ、B を 4/5〜4/10 に差し込む
    late = spark.createDataFrame([(1, "山田", "B", "U", T(2026, 4, 5), 2)], SCHEMA)
    assert apply_events(spark, late, target, **KW) == {"keys": 1, "inserted": 1, "updated": 1, "deleted": 0}
    assert history(spark, target) == [(1, "山田", "A", T(2026, 4, 1), T(2026, 4, 5), False), (1, "山田", "B", T(2026, 4, 5), T(2026, 4, 10), False), (1, "山田", "C", T(2026, 4, 10), None, True)]
    # 最初の版より前の変更が届く
    apply_events(spark, spark.createDataFrame([(1, "山田", "Z", "I", T(2026, 3, 1), 0)], SCHEMA), target, **KW)
    assert history(spark, target)[0] == (1, "山田", "Z", T(2026, 3, 1), T(2026, 4, 1), False)
    assert len(history(spark, target)) == 4
    # 遅れて届いた変更が前後と同じ内容なら、版は増えない（A の途中に A）
    assert apply_events(spark, spark.createDataFrame([(1, "山田", "A", "U", T(2026, 4, 3), 9)], SCHEMA), target, **KW) == {"keys": 1, "inserted": 0, "updated": 0, "deleted": 0}
    ok(spark, target)


def test_correction_of_an_existing_version_and_merging_of_equal_neighbours(spark, schema):
    target = f"{schema}.c"
    apply_events(spark, spark.createDataFrame([(1, "山田", "A", "I", T(2026, 4, 1), 1), (1, "山田", "B", "U", T(2026, 4, 5), 2), (1, "山田", "C", "U", T(2026, 4, 10), 3)], SCHEMA), target, **KW)
    # 4/5 の版の内容を訂正（同じ有効日時）
    assert apply_events(spark, spark.createDataFrame([(1, "山田太郎", "B", "U", T(2026, 4, 5), 5)], SCHEMA), target, **KW) == {"keys": 1, "inserted": 0, "updated": 1, "deleted": 0}
    assert history(spark, target)[1] == (1, "山田太郎", "B", T(2026, 4, 5), T(2026, 4, 10), False)
    # 4/5 の版を「A のまま」に訂正 → 前の版と同じ内容になるので、4/1〜4/10 の 1 つの版にまとまる
    assert apply_events(spark, spark.createDataFrame([(1, "山田", "A", "U", T(2026, 4, 5), 6)], SCHEMA), target, **KW) == {"keys": 1, "inserted": 0, "updated": 1, "deleted": 1}
    assert history(spark, target) == [(1, "山田", "A", T(2026, 4, 1), T(2026, 4, 10), False), (1, "山田", "C", T(2026, 4, 10), None, True)]
    ok(spark, target)


def test_delete_and_reinsert_leave_a_gap_that_survives_later_runs(spark, schema):
    target = f"{schema}.c"
    events = spark.createDataFrame(
        [(1, "山田", "A", "I", T(2026, 4, 1), 1), (1, None, None, "D", T(2026, 4, 5), 2), (1, "山田", "B", "I", T(2026, 4, 10), 3), (2, "佐藤", "A", "I", T(2026, 4, 1), 1), (2, None, None, "D", T(2026, 4, 3), 2), (3, None, None, "D", T(2026, 4, 1), 1)],
        SCHEMA,
    )
    apply_events(spark, events, target, **KW)
    expected = [(1, "山田", "A", T(2026, 4, 1), T(2026, 4, 5), False), (1, "山田", "B", T(2026, 4, 10), None, True), (2, "佐藤", "A", T(2026, 4, 1), T(2026, 4, 3), False)]
    assert history(spark, target) == expected  # 3 は登録がないまま削除 → 何も作らない
    # 別の変更を流しても、空いている期間（4/5〜4/10）はそのまま残る
    apply_events(spark, spark.createDataFrame([(1, "山田", "C", "U", T(2026, 4, 20), 4)], SCHEMA), target, **KW)
    assert history(spark, target, 1) == [(1, "山田", "A", T(2026, 4, 1), T(2026, 4, 5), False), (1, "山田", "B", T(2026, 4, 10), T(2026, 4, 20), False), (1, "山田", "C", T(2026, 4, 20), None, True)]
    # 空いている期間に遅れて届いた登録 → その期間だけの版ができる。削除後の 2 にも再登録できる
    apply_events(spark, spark.createDataFrame([(1, "山田", "X", "I", T(2026, 4, 7), 5), (2, "佐藤", "B", "I", T(2026, 4, 8), 3)], SCHEMA), target, **KW)
    assert history(spark, target, 1)[1] == (1, "山田", "X", T(2026, 4, 7), T(2026, 4, 10), False)
    assert history(spark, target, 2) == [(2, "佐藤", "A", T(2026, 4, 1), T(2026, 4, 3), False), (2, "佐藤", "B", T(2026, 4, 8), None, True)]
    # 現在の版を削除する
    apply_events(spark, spark.createDataFrame([(2, None, None, "D", T(2026, 4, 9), 4)], SCHEMA), target, **KW)
    assert history(spark, target, 2)[-1] == (2, "佐藤", "B", T(2026, 4, 8), T(2026, 4, 9), False)
    ok(spark, target)


def test_only_affected_keys_are_rewritten_and_any_order_gives_the_same_result(spark, schema):
    a, b = f"{schema}.a", f"{schema}.b"
    rows = [(k, f"n{k}", r, "U", T(2026, 4, d), d) for k in range(1, 6) for d, r in [(1, "A"), (3, "B"), (7, "C"), (9, "B")]]
    apply_events(spark, spark.createDataFrame(rows, SCHEMA), a, **KW)  # まとめて
    for chunk in ([r for r in rows if r[5] == 7], [r for r in rows if r[5] == 1], [r for r in rows if r[5] == 9], [r for r in rows if r[5] == 3]):  # ばらばらの順で
        apply_events(spark, spark.createDataFrame(chunk, SCHEMA), b, **KW)
    assert history(spark, a) == history(spark, b)
    before = spark.sql(f"DESCRIBE HISTORY {a}").count()
    metrics = apply_events(spark, spark.createDataFrame([(2, "n2", "S", "U", T(2026, 4, 8), 99)], SCHEMA), a, **KW)
    assert metrics == {"keys": 1, "inserted": 1, "updated": 1, "deleted": 0}  # 他のキーの行には触れない
    assert spark.sql(f"DESCRIBE HISTORY {a}").count() == before + 1
    ok(spark, a)


def test_unsafe_input_is_rejected(spark, schema):
    target = f"{schema}.c"
    good = spark.createDataFrame([(1, "山田", "A", "I", T(2026, 4, 1), 1)], SCHEMA)
    apply_events(spark, good, target, **KW)
    cases = [
        (spark.createDataFrame([(None, "x", "A", "I", T(2026, 4, 1), 1)], SCHEMA), KW, "NULL"),
        (spark.createDataFrame([(2, "x", "A", "I", None, 1)], SCHEMA), KW, "NULL"),
        (spark.createDataFrame([(2, "x", "A", "I", T(2026, 4, 1), 1), (2, "y", "A", "I", T(2026, 4, 1), 2)], SCHEMA), {**KW, "sequence_col": None, "drop_cols": ["op", "seq"]}, "sequence_col"),
        (good.withColumn("is_current", good.id > 0), KW, "予約"),
        (good.withColumn("extra", good.id), KW, "列が入力と合いません"),
        (good, {**KW, "keys": ["missing"]}, "入力にありません"),
        (good, {**KW, "tracked_cols": ["id"]}, "tracked_cols"),
        (good, {**KW, "drop_cols": ["nope"]}, "入力にない列"),
    ]
    for df, kw, message in cases:
        with pytest.raises(HistoryError, match=message):
            apply_events(spark, df, target, **kw)
    assert history(spark, target) == [(1, "山田", "A", T(2026, 4, 1), None, True)]
    # 同じ日時のイベントは、連番が大きいものを採用する
    apply_events(spark, spark.createDataFrame([(2, "x", "A", "I", T(2026, 4, 1), 1), (2, "y", "A", "U", T(2026, 4, 1), 2)], SCHEMA), target, **KW)
    assert history(spark, target, 2) == [(2, "y", "A", T(2026, 4, 1), None, True)]


def test_check_history_detects_broken_tables(spark):
    df = spark.createDataFrame(
        [(1, T(2026, 4, 1), T(2026, 4, 5), False), (1, T(2026, 4, 3), None, True), (2, T(2026, 4, 1), None, True), (2, T(2026, 4, 2), None, True), (3, T(2026, 4, 2), T(2026, 4, 1), False), (4, T(2026, 4, 1), None, False)],
        "id int, valid_from timestamp, valid_to timestamp, is_current boolean",
    )
    assert check_history(df, ["id"]) == {"overlaps": 2, "multiple_current": 1, "inverted": 1, "flag_mismatch": 1}
