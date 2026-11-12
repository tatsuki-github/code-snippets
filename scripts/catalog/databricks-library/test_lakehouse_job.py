import datetime
from decimal import Decimal

import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

import lakehouse_job  # noqa: E402
from conftest import assert_df_equal  # noqa: E402
from dbx_config import EnvConfig  # noqa: E402
from dq_checks import DataQualityError  # noqa: E402

HEADER = "Order ID,Customer ID,Shop,Amount,Status,Ordered At\n"
D = datetime.date


@pytest.fixture()
def env(spark, schema, tmp_path):
    """層ごとのスキーマを、テスト用の接頭辞つきで作る（表名の組み立ては本番と同じ経路を通す）。"""
    cfg = EnvConfig(env="dev", domain="sales", use_catalog=False, schema_prefix=f"{schema}_")
    for layer in ("bronze", "silver", "gold", "ops"):
        spark.sql(f"CREATE SCHEMA {schema}_{layer}")
    yield cfg, tmp_path / "landing"
    for layer in ("bronze", "silver", "gold", "ops"):
        spark.sql(f"DROP SCHEMA IF EXISTS {schema}_{layer} CASCADE")


def put(landing, date, name, body):
    folder = landing / date
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_text(HEADER + body, encoding="utf-8")


def tables(spark, cfg):
    silver = sorted((r["order_id"], r["customer_id"], r["shop"], r["amount"], r["status"], r["order_date"]) for r in spark.table(cfg.table("silver", "orders")).collect())
    gold = sorted(((r["order_date"], r["shop"], r["orders"], r["amount"], r["customers"]) for r in spark.table(cfg.table("gold", "daily_sales")).collect()), key=str)
    return silver, gold


def test_end_to_end_is_idempotent_and_handles_corrections(spark, env):
    cfg, landing = env
    put(landing, "2026-04-01", "a.csv", '1,10,熊本,"1,200",PAID,2026-04-01 01:00:00\n2,11,熊本,800,new,2026-04-01 02:00:00\n3,10,福岡,500, Shipped ,2026-03-31 16:00:00\n4,12,福岡,900,cancelled,2026-04-01 03:00:00\n')
    put(landing, "2026-04-01", "b.csv", "5,13,福岡,abc,paid,2026-04-01 04:00:00\n")  # 金額が数値でない → 隔離
    first = lakehouse_job.run(spark, cfg, str(landing), "2026-04-01", max_error_ratio=0.5)
    assert first["bronze"] == {"batch_id": "2026-04-01", "rows": 5}
    assert (first["silver"]["inserted"], first["silver"]["quarantined"]) == (4, 1)
    expected_silver = [(1, 10, "熊本", Decimal("1200"), "paid", D(2026, 4, 1)), (2, 11, "熊本", Decimal("800"), "new", D(2026, 4, 1)), (3, 10, "福岡", Decimal("500"), "shipped", D(2026, 4, 1)), (4, 12, "福岡", Decimal("900"), "cancelled", D(2026, 4, 1))]
    expected_gold = [(D(2026, 4, 1), "熊本", 2, Decimal("2000"), 2), (D(2026, 4, 1), "福岡", 1, Decimal("500"), 1)]  # 取り消しは除く。3 は日本時間で 4/1
    assert tables(spark, cfg) == (expected_silver, expected_gold)
    assert_df_equal(spark.table(cfg.table("ops", "orders_quarantine")), [(None, ["amount_in_range"])], columns=["amount", "_dq_failed"])

    # 同じ日付で再実行しても、どの層も変わらない
    second = lakehouse_job.run(spark, cfg, str(landing), "2026-04-01", max_error_ratio=0.5)
    assert (second["silver"]["inserted"], second["silver"]["updated"], second["silver"]["deleted"]) == (0, 0, 0)
    assert tables(spark, cfg) == (expected_silver, expected_gold)
    assert spark.table(cfg.table("bronze", "orders")).count() == 5
    assert spark.table(cfg.table("ops", "orders_quarantine")).count() == 1

    # ファイルが修正されて取り込み直し（5 の金額が直った。2 は a.csv と b.csv の両方に入ってしまった）
    put(landing, "2026-04-01", "b.csv", "5,13,福岡,700,paid,2026-04-01 04:00:00\n2,11,熊本,800,paid,2026-04-01 02:00:00\n")
    third = lakehouse_job.run(spark, cfg, str(landing), "2026-04-01", max_error_ratio=0.5)
    # 5 は追加。2 は同じ日の入力で重複しているので、どちらが正しいか決めずに両方を隔離する（Silver の 2 は前回のまま）
    assert (third["silver"]["inserted"], third["silver"]["updated"], third["silver"]["quarantined"]) == (1, 0, 2)
    silver, gold = tables(spark, cfg)
    assert (5, 13, "福岡", Decimal("700"), "paid", D(2026, 4, 1)) in silver and (2, 11, "熊本", Decimal("800"), "new", D(2026, 4, 1)) in silver
    assert sorted(r["_dq_failed"] for r in spark.table(cfg.table("ops", "orders_quarantine")).collect()) == [["order_id_unique"], ["order_id_unique"]]  # 隔離の表も置き換わる
    assert gold == [(D(2026, 4, 1), "熊本", 2, Decimal("2000"), 2), (D(2026, 4, 1), "福岡", 2, Decimal("1200"), 2)]

    # 翌日の分は、前日の集計を変えない
    put(landing, "2026-04-02", "a.csv", "6,10,熊本,300,paid,2026-04-02 01:00:00\n")
    lakehouse_job.run(spark, cfg, str(landing), "2026-04-02")
    _, gold = tables(spark, cfg)
    assert gold == [(D(2026, 4, 1), "熊本", 2, Decimal("2000"), 2), (D(2026, 4, 1), "福岡", 2, Decimal("1200"), 2), (D(2026, 4, 2), "熊本", 1, Decimal("300"), 1)]


def test_quality_gate_stops_before_silver(spark, env):
    cfg, landing = env
    put(landing, "2026-04-01", "a.csv", "1,10,熊本,100,paid,2026-04-01 01:00:00\n")
    lakehouse_job.run(spark, cfg, str(landing), "2026-04-01")
    before = tables(spark, cfg)
    put(landing, "2026-04-02", "bad.csv", "2,,熊本,100,paid,2026-04-02 01:00:00\n3,11,熊本,-5,paid,2026-04-02 01:00:00\n4,12,熊本,100,paid,2026-04-02 01:00:00\n")
    with pytest.raises(DataQualityError) as error:
        lakehouse_job.run(spark, cfg, str(landing), "2026-04-02")  # 既定は 5% まで
    assert {s["rule"]: s["failed"] for s in error.value.summary}["customer_id_not_null"] == 1
    assert tables(spark, cfg) == before  # Silver / Gold は更新されない
    assert spark.table(cfg.table("ops", "orders_quarantine")).count() == 2  # 不合格の行は残っている
    # 入力が空の日も失敗にする（取り込み漏れを「成功」にしない）
    (landing / "2026-04-03").mkdir()
    (landing / "2026-04-03" / "empty.csv").write_text(HEADER, encoding="utf-8")
    with pytest.raises(DataQualityError, match="行数が 0 件"):
        lakehouse_job.run(spark, cfg, str(landing), "2026-04-03")
