import json
import os
import time

import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from pyspark.sql import functions as F  # noqa: E402

from conftest import assert_df_equal  # noqa: E402
from stream_merge import StreamError, append_batch, dedupe_events, run_to_completion, upsert_stream  # noqa: E402

SCHEMA = "id BIGINT, status STRING, amount BIGINT, op STRING, seq BIGINT"


def put(folder, name, rows, mtime=None):
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    path.write_text("".join(json.dumps(dict(zip(["id", "status", "amount", "op", "seq"], r))) + "\n" for r in rows), encoding="utf-8")
    if mtime is not None:
        os.utime(path, (mtime, mtime))


def source(spark, folder):
    return spark.readStream.schema(SCHEMA).option("maxFilesPerTrigger", 1).json(str(folder))


def test_upsert_stream_merges_each_batch_and_resumes(spark, schema, tmp_path):
    target, landing, ckpt = f"{schema}.orders", tmp_path / "in", str(tmp_path / "ckpt")
    kw = dict(keys=["id"], checkpoint=ckpt, order_by="seq", delete_when="op = 'D'", drop_cols=["op"])
    base_mtime = time.time() - 60
    put(landing, "1.json", [(1, "new", 100, "I", 1), (2, "new", 200, "I", 2), (1, "paid", 100, "U", 3)], mtime=base_mtime)  # 同じバッチに同じキー
    put(landing, "2.json", [(2, "x", 0, "D", 4), (3, "new", 300, "I", 5)], mtime=base_mtime + 10)
    result = run_to_completion(upsert_stream(source(spark, landing), target, **kw), timeout_seconds=120)
    assert result["batches"] == 2 and result["last_batch_id"] is not None
    assert_df_equal(spark.table(target), [(1, "paid", 100, 3), (3, "new", 300, 5)])
    # 新しいファイルだけが処理される
    put(landing, "3.json", [(3, "shipped", 300, "U", 6), (4, "new", 400, "I", 7)], mtime=base_mtime + 20)
    result = run_to_completion(upsert_stream(source(spark, landing), target, **kw), timeout_seconds=120)
    assert result["batches"] == 1
    assert_df_equal(spark.table(target), [(1, "paid", 100, 3), (3, "shipped", 300, 6), (4, "new", 400, 7)])
    assert run_to_completion(upsert_stream(source(spark, landing), target, **kw), timeout_seconds=120)["batches"] == 0


def test_replayed_batch_after_a_crash_does_not_duplicate(spark, schema, tmp_path):
    """書き込みの後・チェックポイントの記録の前に落ちた場合を再現する（同じバッチがもう一度流れる）。"""
    target, log, landing, ckpt = f"{schema}.orders", f"{schema}.batches", tmp_path / "in", str(tmp_path / "ckpt")
    put(landing, "1.json", [(1, "new", 100, "I", 1), (2, "new", 200, "I", 2)])
    crash = {"armed": True}
    seen = []

    def record(batch, batch_id, metrics):
        seen.append((batch_id, metrics["inserted"]))
        row = batch.sparkSession.createDataFrame([(batch_id, batch.count())], "batch_id long, n long")
        append_batch(row, log, app_id="orders:batches", batch_id=batch_id)
        if crash["armed"]:
            crash["armed"] = False
            raise RuntimeError("simulated crash after write")

    kw = dict(keys=["id"], checkpoint=ckpt, order_by="seq", drop_cols=["op"], after_merge=record)
    with pytest.raises(Exception, match="simulated crash"):
        run_to_completion(upsert_stream(source(spark, landing), target, **kw), timeout_seconds=120)
    assert spark.table(target).count() == 2 and spark.table(log).count() == 1  # 書き込みは済んでいる
    run_to_completion(upsert_stream(source(spark, landing), target, **kw), timeout_seconds=120)  # 再起動 → バッチ 0 がもう一度流れる
    assert seen == [(0, 2), (0, 0)]  # 2 回目は何も追加されない
    assert_df_equal(spark.table(target), [(1, "new", 100, 1), (2, "new", 200, 2)])
    assert_df_equal(spark.table(log), [(0, 2)])  # 追記も 1 行だけ


def test_before_merge_can_shape_and_filter_each_batch(spark, schema, tmp_path):
    target, landing = f"{schema}.orders", tmp_path / "in"
    put(landing, "1.json", [(1, " PAID ", 100, "I", 1), (None, "x", 1, "I", 2), (2, "new", -5, "I", 3)])
    shape = lambda batch, _id: batch.filter("id IS NOT NULL AND amount >= 0").withColumn("status", F.lower(F.trim("status")))  # noqa: E731
    run_to_completion(upsert_stream(source(spark, landing), target, keys=["id"], checkpoint=str(tmp_path / "c"), order_by="seq", drop_cols=["op"], before_merge=shape), timeout_seconds=120)
    assert_df_equal(spark.table(target), [(1, "paid", 100, 1)])


def test_append_batch_is_idempotent_per_app_and_batch(spark, schema):
    target = f"{schema}.log"
    df = spark.createDataFrame([(1,), (2,)], "n int")
    for _ in range(3):
        append_batch(df, target, app_id="s1:log", batch_id=0)
    append_batch(df, target, app_id="s1:log", batch_id=1)
    append_batch(df, target, app_id="s2:log", batch_id=0)  # 別のストリームは別に数える
    assert spark.table(target).count() == 6
    append_batch(spark.createDataFrame([(3, "x")], "n int, extra string"), target, app_id="s1:log", batch_id=2, merge_schema=True)
    assert spark.table(target).columns == ["n", "extra"]
    for bad in [dict(app_id="a b", batch_id=0), dict(app_id="", batch_id=0), dict(app_id="ok", batch_id=-1), dict(app_id="ok", batch_id="0")]:
        with pytest.raises(StreamError):
            append_batch(df, target, **bad)


def test_dedupe_events_drops_resent_events(spark, schema, tmp_path):
    landing, target = tmp_path / "in", f"{schema}.events"
    landing.mkdir()
    rows = [("e1", "2026-04-01T00:00:00Z"), ("e2", "2026-04-01T00:01:00Z"), ("e1", "2026-04-01T00:02:00Z"), ("e3", "2026-04-01T00:03:00Z"), ("e2", "2026-04-01T00:04:00Z")]
    (landing / "1.json").write_text("".join(json.dumps({"event_id": i, "at": t}) + "\n" for i, t in rows), encoding="utf-8")
    stream = spark.readStream.schema("event_id STRING, at TIMESTAMP").json(str(landing))
    query = dedupe_events(stream, ["event_id"], "at", delay="10 minutes").writeStream.format("delta").option("checkpointLocation", str(tmp_path / "c")).trigger(availableNow=True).toTable(target)
    run_to_completion(query, timeout_seconds=120)
    assert sorted(r["event_id"] for r in spark.table(target).collect()) == ["e1", "e2", "e3"]
    for kwargs in [dict(id_cols=[], event_time="at"), dict(id_cols=["missing"], event_time="at"), dict(id_cols=["event_id"], event_time="at", delay="soon")]:
        with pytest.raises(StreamError):
            dedupe_events(stream, **kwargs)
    with pytest.raises(StreamError):
        dedupe_events(spark.createDataFrame([("e", None)], "event_id string, at timestamp"), ["event_id"], "at")


def test_invalid_settings_are_rejected(spark, schema, tmp_path):
    landing = tmp_path / "in"
    put(landing, "1.json", [(1, "new", 100, "I", 1)])
    stream, target = source(spark, landing), f"{schema}.t"
    with pytest.raises(StreamError, match="ストリーミング"):
        upsert_stream(spark.createDataFrame([(1, 1)], "id int, seq int"), target, ["id"], "c", order_by="seq")
    with pytest.raises(StreamError, match="checkpoint"):
        upsert_stream(stream, target, ["id"], " ", order_by="seq")
    with pytest.raises(StreamError, match="order_by"):
        upsert_stream(stream, target, ["id"], "c", order_by="")
    with pytest.raises(StreamError, match="キーの列"):
        upsert_stream(stream, target, ["missing"], "c", order_by="seq")
