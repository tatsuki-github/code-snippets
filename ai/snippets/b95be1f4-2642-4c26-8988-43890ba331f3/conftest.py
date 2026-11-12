"""PySpark + Delta Lake のテスト雛形（pytest）。

Databricks 向けの変換処理を、クラスターなしでローカルの Spark で検証するための fixture。
- spark: セッション全体で 1 つの SparkSession（Delta 有効・UTC・シャッフル 1 分割・UI なし）
- schema: テストごとの空のスキーマ（終了時に削除）。表名は f"{schema}.orders" のように作る
- assert_df_equal: 列名・型・行（順不同）の比較。差分を見やすく表示する

必要なもの: pip install pyspark delta-spark pytest（Java 17 以上）。初回は Delta の jar を Maven から取得する。
Unity Catalog・Auto Loader・Lakeflow 宣言型パイプライン（DLT）・Photon はローカルにはないので、Databricks 上で別に確認する。
"""
from __future__ import annotations

import uuid
from typing import Iterable, Sequence

import pytest

try:  # pyspark がない環境では、Spark を使うテストだけを skip する
    from pyspark.sql import DataFrame, SparkSession
except ImportError:  # pragma: no cover
    DataFrame = SparkSession = None  # type: ignore[assignment,misc]


@pytest.fixture(scope="session")
def spark(tmp_path_factory: pytest.TempPathFactory):
    pytest.importorskip("pyspark")
    delta = pytest.importorskip("delta")
    warehouse = tmp_path_factory.mktemp("warehouse")
    builder = (
        SparkSession.builder.master("local[2]")
        .appName("unit-tests")
        .config("spark.sql.extensions", "io.delta.sql.DeltaSparkSessionExtension")
        .config("spark.sql.catalog.spark_catalog", "org.apache.spark.sql.delta.catalog.DeltaCatalog")
        .config("spark.sql.warehouse.dir", str(warehouse))
        .config("spark.sql.session.timeZone", "UTC")  # Databricks の既定と同じ。日時の期待値がずれないようにする
        .config("spark.sql.shuffle.partitions", "1")
        .config("spark.default.parallelism", "1")
        .config("spark.ui.enabled", "false")
        .config("spark.sql.ansi.enabled", "true")  # Databricks（DBR 17 / Spark 4）と同じく、不正なキャストを例外にする
        .config("spark.databricks.delta.snapshotPartitions", "1")
        .config("spark.driver.extraJavaOptions", f"-Dderby.system.home={warehouse}")
    )
    session = delta.configure_spark_with_delta_pip(builder).getOrCreate()
    session.sparkContext.setLogLevel("ERROR")
    yield session
    session.stop()


@pytest.fixture()
def schema(spark):
    """テストごとの空のスキーマ名を返す（並列実行や再実行で表が衝突しないようにする）。"""
    name = f"t_{uuid.uuid4().hex[:12]}"
    spark.sql(f"CREATE SCHEMA {name}")
    yield name
    spark.sql(f"DROP SCHEMA IF EXISTS {name} CASCADE")


def rows_of(df, columns: Sequence[str] | None = None) -> list[tuple]:
    """比較用に、行をタプルの一覧にして並べ替える（None を含んでも並べ替えられるようにする）。"""
    cols = list(columns or df.columns)
    rows = [tuple(r[c] for c in cols) for r in df.select(*cols).collect()]
    return sorted(rows, key=lambda r: tuple((v is None, str(v)) for v in r))


def assert_df_equal(actual, expected: "DataFrame | Iterable[tuple]", *, columns: Sequence[str] | None = None, check_types: bool = True) -> None:
    """DataFrame を比較する（行の順序は問わない）。expected は DataFrame か、タプルの一覧。

    columns を渡すと、その列だけを、その順で比べる（監査列など、比べたくない列を外す）。
    """
    cols = list(columns or actual.columns)
    missing = [c for c in cols if c not in actual.columns]
    assert not missing, f"actual に列がありません: {missing}（実際の列: {actual.columns}）"
    if DataFrame is not None and isinstance(expected, DataFrame):
        assert [c for c in expected.columns if not columns or c in cols] == cols, f"列が違います: actual={cols} expected={expected.columns}"
        if check_types:
            a = {f.name: f.dataType.simpleString() for f in actual.schema.fields if f.name in cols}
            e = {f.name: f.dataType.simpleString() for f in expected.schema.fields if f.name in cols}
            assert a == e, f"型が違います: actual={a} expected={e}"
        want = rows_of(expected, cols)
    else:
        want = sorted((tuple(r) for r in expected), key=lambda r: tuple((v is None, str(v)) for v in r))
    got = rows_of(actual, cols)
    if got != want:
        only_actual = [r for r in got if r not in want]
        only_expected = [r for r in want if r not in got]
        raise AssertionError(f"行が違います（列: {cols}）\n actual だけ: {only_actual[:10]}\n expected だけ: {only_expected[:10]}\n 件数: actual={len(got)} expected={len(want)}")
