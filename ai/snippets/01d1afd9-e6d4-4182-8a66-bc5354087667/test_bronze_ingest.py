import datetime
import json

import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from bronze_ingest import IngestError, add_ingest_metadata, autoloader_options, check_batch_id, ingest_batch, read_files, write_bronze_stream  # noqa: E402
from conftest import assert_df_equal  # noqa: E402


def write(path, name, text):
    path.mkdir(parents=True, exist_ok=True)
    (path / name).write_text(text, encoding="utf-8")


def test_metadata_columns_and_source_file(spark, tmp_path):
    write(tmp_path / "in", "a.csv", "id,name\n1,山田\n")
    df = add_ingest_metadata(read_files(spark, str(tmp_path / "in"), "csv", "id STRING, name STRING"), "2026-04-01", ingested_at="2026-04-01 09:00:00")
    row = df.collect()[0]
    assert (row["id"], row["name"], row["_batch_id"], row["_ingested_at"]) == ("1", "山田", "2026-04-01", datetime.datetime(2026, 4, 1, 9))
    assert row["_source_file"].endswith("/in/a.csv")
    memory = add_ingest_metadata(spark.createDataFrame([(1,)], "id int"), "run-1")
    assert memory.columns == ["id", "_ingested_at", "_source_file", "_batch_id"]
    assert memory.collect()[0]["_source_file"] is None and memory.collect()[0]["_ingested_at"] is not None
    with pytest.raises(IngestError, match="既にあります"):
        add_ingest_metadata(memory, "run-2")


def test_read_files_keeps_unparseable_rows(spark, tmp_path):
    write(tmp_path / "j", "a.json", '{"id": 1, "v": "a"}\n{"id": "x", "v": "b"}\nnot json\n{"id": 2, "v": "改行\\nあり"}\n')
    df = read_files(spark, str(tmp_path / "j"), "json", "id BIGINT, v STRING").cache()  # _corrupt_record だけを参照する問い合わせは cache が必要
    assert df.columns == ["id", "v", "_corrupt_record"]
    rows = sorted(((r["id"], r["v"], r["_corrupt_record"]) for r in df.collect()), key=str)
    assert (1, "a", None) in rows and (2, "改行\nあり", None) in rows
    assert (None, None, "not json") in rows
    assert df.filter("_corrupt_record IS NOT NULL").count() == 2  # 型が合わない行も残る
    write(tmp_path / "c", "a.csv", 'id,memo\n1,"a,b"\n2,"複数行\nのメモ ""引用"""\n')
    assert_df_equal(read_files(spark, str(tmp_path / "c"), "csv", "id STRING, memo STRING"), [("1", "a,b"), ("2", '複数行\nのメモ "引用"')], columns=["id", "memo"])
    with pytest.raises(IngestError):
        read_files(spark, "x", "xlsx", "id STRING")
    with pytest.raises(IngestError):
        read_files(spark, "x", "csv", " ")


def test_ingest_batch_is_idempotent_per_batch(spark, schema):
    target = f"{schema}.orders"
    day1 = spark.createDataFrame([("1", "100"), ("2", "200")], "id string, amount string")
    assert ingest_batch(spark, day1, target, "2026-04-01") == {"batch_id": "2026-04-01", "rows": 2}
    assert ingest_batch(spark, spark.createDataFrame([("3", "300")], "id string, amount string"), target, "2026-04-02")["rows"] == 1
    # 同じ日を取り込み直す（修正されたファイル）。その日の行だけが置き換わる
    fixed = spark.createDataFrame([("1", "150"), ("2", "200"), ("9", "900")], "id string, amount string")
    assert ingest_batch(spark, fixed, target, "2026-04-01") == {"batch_id": "2026-04-01", "rows": 3}
    assert_df_equal(spark.table(target), [("1", "150", "2026-04-01"), ("2", "200", "2026-04-01"), ("9", "900", "2026-04-01"), ("3", "300", "2026-04-02")], columns=["id", "amount", "_batch_id"])
    # 列が増えた場合は表に追加される（既存の行は NULL）
    ingest_batch(spark, spark.createDataFrame([("4", "400", "tokyo")], "id string, amount string, shop string"), target, "2026-04-03")
    assert spark.table(target).filter("shop IS NULL").count() == 4
    for bad in ["", "2026/04/01", "a' OR '1'='1", "x" * 101, None, "-x"]:
        with pytest.raises(IngestError):
            ingest_batch(spark, day1, target, bad)
    assert spark.table(target).count() == 5


def test_ingest_batch_partitioned(spark, schema):
    target = f"{schema}.events"
    ingest_batch(spark, spark.createDataFrame([("1", "2026-04-01")], "id string, d string"), target, "b1", partition_by=["d"])
    assert spark.sql(f"DESCRIBE DETAIL {target}").collect()[0]["partitionColumns"] == ["d"]


def test_stream_processes_only_new_files(spark, schema, tmp_path):
    target, src, ckpt = f"{schema}.events", tmp_path / "landing", str(tmp_path / "ckpt")

    def run(batch_id):
        stream = spark.readStream.schema("id BIGINT, v STRING").json(str(src))
        write_bronze_stream(stream, target, ckpt, batch_id=batch_id).awaitTermination()

    write(src, "1.json", json.dumps({"id": 1, "v": "a"}) + "\n" + json.dumps({"id": 2, "v": "b"}) + "\n")
    run("run-1")
    run("run-1b")  # 新しいファイルがなければ何も増えない
    write(src, "2.json", json.dumps({"id": 3, "v": "c"}) + "\n")
    run("run-2")
    rows = sorted((r["id"], r["_batch_id"], r["_source_file"].rsplit("/", 1)[1]) for r in spark.table(target).collect())
    assert rows == [(1, "run-1", "1.json"), (2, "run-1", "1.json"), (3, "run-2", "2.json")]
    with pytest.raises(IngestError, match="ストリーミング"):
        write_bronze_stream(spark.createDataFrame([(1,)], "id int"), target, ckpt, batch_id="x")
    with pytest.raises(IngestError):
        write_bronze_stream(spark.readStream.schema("id BIGINT").json(str(src)), target, " ", batch_id="x")


def test_autoloader_options():
    assert autoloader_options("json", "/Volumes/c/s/v/_schema") == {
        "cloudFiles.format": "json",
        "cloudFiles.schemaLocation": "/Volumes/c/s/v/_schema",
        "cloudFiles.schemaEvolutionMode": "addNewColumns",
        "cloudFiles.inferColumnTypes": "false",
        "rescuedDataColumn": "_rescued_data",
    }
    csv = autoloader_options("csv", "/x", schema_hints="amount DECIMAL(12,0)", evolution_mode="none", infer_column_types=True, max_files_per_trigger=100, extra={"encoding": "Shift_JIS"})
    assert csv["cloudFiles.schemaHints"] == "amount DECIMAL(12,0)" and csv["cloudFiles.maxFilesPerTrigger"] == "100" and csv["header"] == "true" and csv["encoding"] == "Shift_JIS"
    assert "rescuedDataColumn" not in csv and csv["cloudFiles.inferColumnTypes"] == "true"
    for kwargs in [{"file_format": "xlsx"}, {"schema_location": " "}, {"evolution_mode": "auto"}, {"max_files_per_trigger": 0}, {"extra": {"cloudFiles.format": "csv"}}]:
        with pytest.raises(IngestError):
            autoloader_options(**{"file_format": "json", "schema_location": "/x", **kwargs})
    assert check_batch_id("run-2026-04-01T09:00") == "run-2026-04-01T09:00"
