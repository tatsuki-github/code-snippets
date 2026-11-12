"""system_tables_monitoring.sql の検査（システムテーブルはローカルにないので、実行はしない。構文の解析までを行う）。"""
import pathlib
import re

import pytest

HERE = pathlib.Path(__file__).parent
SQL = (HERE / "system_tables_monitoring.sql").read_text(encoding="utf-8")
STATEMENTS = [s.strip() for s in re.sub(r"--[^\n]*", "", SQL).split(";") if s.strip()]


def test_every_statement_is_a_read_only_query():
    assert len(STATEMENTS) == 6
    titles = re.findall(r"^-- (\d)\. ", SQL, flags=re.M)
    assert titles == ["1", "2", "3", "4", "5", "6"]
    for s in STATEMENTS:
        assert re.match(r"^(SELECT|WITH)\b", s), s[:40]
        assert not re.search(r"\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|GRANT|TRUNCATE)\b", s, flags=re.I), s[:40]
        assert s.count("(") == s.count(")") and s.count("'") % 2 == 0, s[:40]


def test_only_system_tables_are_read_and_time_ranges_are_bounded():
    tables = set(re.findall(r"\b(?:FROM|JOIN)\s+(system\.[a-z_]+\.[a-z_]+)", SQL))
    assert tables == {"system.billing.usage", "system.billing.list_prices", "system.lakeflow.jobs", "system.lakeflow.job_run_timeline", "system.query.history", "system.access.table_lineage"}
    referenced = set(re.findall(r"\b(?:FROM|JOIN)\s+([a-z_]+(?:\.[a-z_]+)*)", SQL))
    assert {t for t in referenced if "." in t} == tables  # システムテーブル以外の表を読まない（CTE の名前は除く）
    for s in STATEMENTS:
        if "system.lakeflow.jobs\n" in s and "job_run_timeline" not in s and "billing" not in s:
            continue
        assert re.search(r"date_sub\(current_date\(\), (:days|\d+)\)", s), f"期間の絞り込みがありません: {s[:60]}"  # 全期間を走査しない


def test_parameters_are_named_and_prices_are_joined_by_validity_period():
    assert set(re.findall(r"(?<![:\w]):([a-z_]+)\b", SQL.replace("::", ""))) - {"name"} == {"days", "min_seconds", "table_full_name"}
    assert "'{{" not in SQL and "${" not in SQL  # 文字列の埋め込みを使わない
    price_joins = [s for s in STATEMENTS if "system.billing.list_prices" in s]
    assert len(price_joins) == 3
    for s in price_joins:
        for condition in ["u.sku_name = p.sku_name", "u.cloud = p.cloud", "u.usage_unit = p.usage_unit", "u.usage_end_time >= p.price_start_time", "p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time"]:
            assert condition in s, condition  # 単価は、利用した時点で有効だったものを使う（期間を見ないと行が重複する）


def test_statements_parse_with_spark_sql(spark):
    """Spark の SQL の構文解析に通ること（表がなくても解析はできる。列名の正しさまでは確かめられない）。"""
    pytest.importorskip("pyspark")
    parser = spark._jsparkSession.sessionState().sqlParser()
    example = (HERE / "example.sql").read_text(encoding="utf-8") if (HERE / "example.sql").exists() else (HERE / "system_tables_monitoring.example.sql").read_text(encoding="utf-8")
    extra = [s.strip() for s in re.sub(r"--[^\n]*", "", example).split(";") if s.strip()]
    assert len(extra) == 3
    for statement in [*STATEMENTS, *extra]:
        parser.parsePlan(statement)
    with pytest.raises(Exception):
        parser.parsePlan("SELECT * FROM (")  # 解析が効いていることの確認
