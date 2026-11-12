import pytest

pytest.importorskip("pyspark")

from pyspark.sql import functions as F  # noqa: E402

from conftest import assert_df_equal  # noqa: E402
from perf_diagnose import DiagnoseError, analyze_plan, key_skew, layout_advice, plan_findings, plan_text, salted_join  # noqa: E402

GB = 1024**3


def test_key_skew_reports_the_heaviest_keys(spark):
    rows = [(0, "x")] * 60 + [(1, "x")] * 20 + [(None, "x")] * 10 + [(k, "x") for k in range(2, 12)]
    skew = key_skew(spark.createDataFrame(rows, "id int, v string"), ["id"], top=3)
    assert (skew["rows"], skew["distinct_keys"], skew["null_keys"], skew["skewed"]) == (100, 13, 10, True)
    assert skew["top"] == [{"key": {"id": 0}, "rows": 60, "share": 0.6}, {"key": {"id": 1}, "rows": 20, "share": 0.2}, {"key": {"id": None}, "rows": 10, "share": 0.1}]
    even = key_skew(spark.range(1000).withColumn("k", F.col("id") % 100), ["k"])
    assert even["skewed"] is False and even["max_share"] == 0.01
    assert key_skew(spark.createDataFrame([], "id int"), ["id"]) == {"rows": 0, "distinct_keys": 0, "null_keys": 0, "top": [], "max_share": 0.0, "skewed": False}
    for kwargs in [dict(keys=[]), dict(keys=["missing"]), dict(keys=["id"], top=0), dict(keys=["id"], share_threshold=0)]:
        with pytest.raises(DiagnoseError):
            key_skew(spark.createDataFrame([(1,)], "id int"), **kwargs)


def test_salted_join_gives_the_same_result_as_a_plain_join(spark):
    left = spark.createDataFrame([(0, i) for i in range(500)] + [(k, 1000 + k) for k in range(1, 30)] + [(99, -1), (None, -2)], "id int, n int")
    right = spark.createDataFrame([(k, f"name{k}") for k in range(0, 20)] + [(None, "null")], "id int, name string")
    for how in ("inner", "left"):
        expected = left.join(right, ["id"], how)
        got = salted_join(left, right, ["id"], buckets=8, how=how)
        assert got.columns == expected.columns
        assert_df_equal(got, expected)
    assert salted_join(left, right, ["id"], how="left").count() == left.count()
    for kwargs in [dict(how="full"), dict(how="right"), dict(buckets=1), dict(buckets=2.5)]:
        with pytest.raises(DiagnoseError):
            salted_join(left, right, ["id"], **kwargs)
    with pytest.raises(DiagnoseError):
        salted_join(left.withColumn("_salt", F.lit(1)), right, ["id"])
    with pytest.raises(DiagnoseError):
        salted_join(left, right, ["nope"])


def test_plan_findings_on_real_plans(spark):
    spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "-1")
    try:
        a, b = spark.range(100).withColumnRenamed("id", "a"), spark.range(100).withColumnRenamed("id", "b")
        issues = lambda df: sorted(f["issue"] for f in plan_findings(df))  # noqa: E731
        assert issues(a.crossJoin(b)) == ["cartesian_product"]
        assert "nested_loop_join" in issues(a.join(F.broadcast(b), F.col("a") < F.col("b")))
        assert issues(a.join(b, F.col("a") == F.col("b"))) == []
        udf = F.udf(lambda x: x + 1, "long")
        assert "python_udf" in issues(a.select(udf("a")))
        assert "single_partition" in issues(a.repartition(4).withColumn("rn", F.row_number().over(__import__("pyspark").sql.Window.orderBy("a"))))
        many = a
        for i in range(4):
            many = many.join(spark.range(100).withColumnRenamed("id", f"k{i}"), F.col("a") == F.col(f"k{i}"))
        assert "many_shuffle_joins" in issues(many)
        text = plan_text(a.join(b, F.col("a") == F.col("b")))
        assert "SortMergeJoin" in text and "== Physical Plan ==" in text
    finally:
        spark.conf.unset("spark.sql.autoBroadcastJoinThreshold")


def test_partition_pruning_is_detected_on_a_partitioned_table(spark, schema):
    pytest.importorskip("delta")
    table = f"{schema}.events"
    spark.range(100).withColumn("d", (F.col("id") % 5).cast("string")).write.format("delta").partitionBy("d").saveAsTable(table)
    pruned = [f["issue"] for f in plan_findings(spark.table(table).filter("d = '1'"), partitioned_tables=[table])]
    unpruned = plan_findings(spark.table(table).filter("id = 1"), partitioned_tables=[table])
    assert "no_partition_pruning" not in pruned and [f["issue"] for f in unpruned] == ["no_partition_pruning"] and table in unpruned[0]["detail"]
    assert plan_findings(spark.table(table).filter("id = 1")) == []  # 表を指定しなければ、指摘しない
    assert plan_findings(spark.table(table).filter("id = 1"), partitioned_tables=["other.table"]) == []


def test_analyze_plan_on_text_and_layout_advice():
    assert analyze_plan("") == []
    assert [f["issue"] for f in analyze_plan("+- CartesianProduct\n   :- Exchange SinglePartition, ENSURE_REQUIREMENTS")] == ["cartesian_product", "single_partition"]
    scan = "(1) Scan parquet spark_catalog.s.events\nOutput [1]: [id#1L]\nPushedFilters: [IsNotNull(id)]\n(2) Filter\nInput [1]: [id#1L]"
    assert [f["issue"] for f in analyze_plan(scan, partitioned_tables=["s.events"])] == ["no_partition_pruning"]
    assert analyze_plan(scan.replace("PushedFilters: [IsNotNull(id)]", "PartitionFilters: [(d#2 = 1)]"), partitioned_tables=["s.events"]) == []
    assert analyze_plan(scan, partitioned_tables=["s.events_archive", "s.event", "vents"]) == []  # 名前の一部だけの一致では指摘しない
    assert len(analyze_plan(scan, partitioned_tables=["events", "spark_catalog.s.events"])) == 2  # 表名だけ・カタログつきでも指定できる
    assert all(set(f) == {"issue", "detail", "advice"} for f in analyze_plan("BroadcastNestedLoopJoin BuildRight, Inner\nBatchEvalPython [f(a)]"))
    small_partitioned = layout_advice({"sizeInBytes": 20 * GB, "numFiles": 4000, "partitionColumns": ["order_date"]}, partition_count=2000)
    assert len(small_partitioned) == 3 and "リキッドクラスタリング" in small_partitioned[0] and "細かすぎる" in small_partitioned[1] and "小さなファイル" in small_partitioned[2]
    assert layout_advice({"sizeInBytes": 500 * GB, "numFiles": 4000, "partitionColumns": [], "clusteringColumns": []}) == ["表が 500 GB あり、区切りもクラスタリングもありません。よく絞り込む列で CLUSTER BY する"]
    assert layout_advice({"sizeInBytes": 500 * GB, "numFiles": 4000, "clusteringColumns": ["customer_id"]}) == []
    assert layout_advice({"sizeInBytes": 2000 * GB, "numFiles": 20000, "partitionColumns": ["d"]}, partition_count=365) == []
    assert "併用できません" in layout_advice({"sizeInBytes": 2000 * GB, "numFiles": 100, "partitionColumns": ["d"], "clusteringColumns": ["c"]})[0]
    assert layout_advice({}) == []
