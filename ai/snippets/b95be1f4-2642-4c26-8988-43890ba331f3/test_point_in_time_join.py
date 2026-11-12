import datetime
import random

import pytest

pytest.importorskip("pyspark")

from conftest import assert_df_equal  # noqa: E402
from point_in_time_join import PointInTimeError, as_of_join, build_training_set, check_no_leakage  # noqa: E402

T = datetime.datetime


@pytest.fixture()
def data(spark):
    labels = spark.createDataFrame(
        [(1, T(2026, 4, 10), 1), (1, T(2026, 4, 1), 0), (1, T(2026, 3, 1), 0), (2, T(2026, 4, 10), 1), (3, T(2026, 4, 10), 0), (1, T(2026, 4, 5, 12), 0)],
        "id int, as_of timestamp, y int",
    )
    features = spark.createDataFrame(
        [(1, T(2026, 4, 1), 10.0, "a"), (1, T(2026, 4, 5), 20.0, None), (1, T(2026, 4, 12), 99.0, "future"), (2, T(2026, 4, 11), 5.0, "late")],
        "id int, at timestamp, score double, tag string",
    )
    return labels, features


def test_uses_latest_feature_at_or_before_the_label_time(data):
    labels, features = data
    out = as_of_join(labels, features, ["id"], label_time="as_of", feature_time="at", keep_feature_time=True)
    assert out.columns == ["id", "as_of", "y", "score", "tag", "at"]
    assert_df_equal(
        out,
        [
            (1, T(2026, 4, 10), 1, 20.0, None, T(2026, 4, 5)),  # 4/12 の値（未来）は使わない。tag は NULL のまま（前の行の値を持ち越さない）
            (1, T(2026, 4, 1), 0, 10.0, "a", T(2026, 4, 1)),  # 同じ時刻は使う
            (1, T(2026, 3, 1), 0, None, None, None),  # まだ特徴量がない
            (2, T(2026, 4, 10), 1, None, None, None),  # 特徴量はあるが、すべて未来
            (3, T(2026, 4, 10), 0, None, None, None),  # 特徴量が 1 つもないキー
            (1, T(2026, 4, 5, 12), 0, 20.0, None, T(2026, 4, 5)),
        ],
    )
    assert check_no_leakage(out, "as_of", ["at"]) == {"at": 0}
    assert out.count() == labels.count()


def test_strict_inequality_max_age_and_prefix(data):
    labels, features = data
    strict = as_of_join(labels, features, ["id"], label_time="as_of", feature_time="at", include_equal=False)
    assert_df_equal(strict.filter("id = 1"), [(T(2026, 4, 10), 20.0), (T(2026, 4, 1), None), (T(2026, 3, 1), None), (T(2026, 4, 5, 12), 20.0)], columns=["as_of", "score"])
    aged = as_of_join(labels, features, ["id"], label_time="as_of", feature_time="at", max_age_seconds=86400, prefix="f_", keep_feature_time=True)
    assert aged.columns == ["id", "as_of", "y", "f_score", "f_tag", "f_at"]
    # 4/10 から見て 4/5 の値は 5 日前 → 使わない。4/5 12:00 から見て 4/5 0:00 は 12 時間前 → 使う
    assert_df_equal(aged.filter("id = 1"), [(T(2026, 4, 10), None, None), (T(2026, 4, 1), 10.0, T(2026, 4, 1)), (T(2026, 3, 1), None, None), (T(2026, 4, 5, 12), 20.0, T(2026, 4, 5))], columns=["as_of", "f_score", "f_at"])


def test_matches_a_naive_implementation_on_random_data(spark):
    rng = random.Random(7)
    base = T(2026, 1, 1)
    labels = [(rng.randint(1, 8), base + datetime.timedelta(hours=rng.randint(0, 400)), i) for i in range(200)]
    features = {}
    for _ in range(300):
        features[(rng.randint(1, 8), base + datetime.timedelta(hours=rng.randint(0, 400)))] = rng.random()
    feature_rows = [(k, t, v) for (k, t), v in features.items()]

    def naive(key, at, max_age):
        candidates = [(t, v) for (k, t), v in features.items() if k == key and t <= at and (max_age is None or (at - t).total_seconds() <= max_age)]
        return max(candidates)[1] if candidates else None

    ldf = spark.createDataFrame(labels, "id int, as_of timestamp, n int")
    fdf = spark.createDataFrame(feature_rows, "id int, at timestamp, v double")
    for max_age in (None, 36 * 3600):
        got = {r["n"]: r["v"] for r in as_of_join(ldf.repartition(4), fdf.repartition(3), ["id"], label_time="as_of", feature_time="at", max_age_seconds=max_age).collect()}
        assert got == {n: naive(k, at, max_age) for k, at, n in labels}


def test_training_set_from_several_tables(spark, data):
    labels, features = data
    plan = spark.createDataFrame([(1, T(2026, 1, 1), "free"), (1, T(2026, 4, 3), "pro"), (2, T(2026, 2, 1), "free")], "id int, changed_at timestamp, plan string")
    out = build_training_set(labels, {"usage": {"df": features, "keys": ["id"], "time": "at", "max_age_seconds": 7 * 86400}, "plan": {"df": plan, "keys": ["id"], "time": "changed_at"}}, label_time="as_of")
    assert out.columns == ["id", "as_of", "y", "usage_score", "usage_tag", "usage_at", "plan_plan", "plan_changed_at"]
    assert_df_equal(out, [(1, T(2026, 4, 10), 20.0, "pro"), (1, T(2026, 4, 1), 10.0, "free"), (1, T(2026, 3, 1), None, "free"), (2, T(2026, 4, 10), None, "free"), (3, T(2026, 4, 10), None, None), (1, T(2026, 4, 5, 12), 20.0, "pro")], columns=["id", "as_of", "usage_score", "plan_plan"])
    assert check_no_leakage(out, "as_of", ["usage_at", "plan_changed_at"]) == {"usage_at": 0, "plan_changed_at": 0}
    # 普通の結合（時点を見ない）で作ると、未来の値が混ざることを検出できる
    leaky = labels.join(features.withColumnRenamed("at", "feature_at"), "id")
    assert check_no_leakage(leaky, "as_of", ["feature_at"])["feature_at"] > 0
    with pytest.raises(PointInTimeError):
        build_training_set(labels, {"bad name": {"df": features, "keys": ["id"], "time": "at"}}, label_time="as_of")
    with pytest.raises(PointInTimeError, match="指定が足りません"):
        build_training_set(labels, {"usage": {"df": features, "keys": ["id"]}}, label_time="as_of")


def test_composite_keys_and_invalid_input(spark, data):
    labels, features = data
    l2 = spark.createDataFrame([("jp", 1, T(2026, 4, 2)), ("us", 1, T(2026, 4, 2))], "region string, id int, as_of timestamp")
    f2 = spark.createDataFrame([("jp", 1, T(2026, 4, 1), 1.0), ("us", 1, T(2026, 4, 3), 2.0)], "region string, id int, at timestamp, v double")
    assert_df_equal(as_of_join(l2, f2, ["region", "id"], label_time="as_of", feature_time="at"), [("jp", 1, T(2026, 4, 2), 1.0), ("us", 1, T(2026, 4, 2), None)])
    kw = dict(label_time="as_of", feature_time="at")
    cases = [
        (dict(keys=[]), "keys"),
        (dict(keys=["missing"]), "列がありません"),
        (dict(keys=["id"], max_age_seconds=0), "max_age_seconds"),
        (dict(keys=["id"], prefix="1bad"), "prefix"),
    ]
    for extra, message in cases:
        with pytest.raises(PointInTimeError, match=message):
            as_of_join(labels, features, **{**kw, **extra})
    with pytest.raises(PointInTimeError, match="重なります"):
        as_of_join(labels.withColumnRenamed("y", "score"), features, ["id"], **kw)
    with pytest.raises(PointInTimeError, match="複数あります"):
        as_of_join(labels, features.union(features.filter("id = 2")), ["id"], **kw)
    with pytest.raises(PointInTimeError):
        check_no_leakage(labels, "as_of", [])
