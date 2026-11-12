import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from conftest import assert_df_equal  # noqa: E402
from pii_erasure import ErasureError, Target, erase_subjects, find_subjects, pseudonymize, purge_statements, verify_erased  # noqa: E402


@pytest.fixture()
def targets(spark, schema):
    customers, orders, inquiries = f"{schema}.customers", f"{schema}.orders", f"{schema}.inquiries"
    spark.sql(f"CREATE TABLE {customers} (customer_id BIGINT, name STRING, email STRING) USING delta")
    spark.sql(f"INSERT INTO {customers} VALUES (1, '山田', 'a@example.com'), (2, '佐藤', 'b@example.com'), (3, '鈴木', 'c@example.com')")
    spark.sql(f"CREATE TABLE {orders} (order_id INT, customer_id BIGINT, shipping_name STRING, phone STRING, amount INT) USING delta")
    spark.sql(f"INSERT INTO {orders} VALUES (10, 1, '山田', '090', 100), (11, 1, '山田', '090', 200), (12, 2, '佐藤', '080', 300), (13, NULL, NULL, NULL, 400)")
    spark.sql(f"CREATE TABLE {inquiries} (id INT, customer_id STRING, body STRING) USING delta")  # ID が文字列の表
    spark.sql(f"INSERT INTO {inquiries} VALUES (1, '1', 'x'), (2, '3', 'y')")
    return [
        Target(customers, "customer_id"),
        Target(orders, "customer_id", mode="anonymize", anonymize={"shipping_name": None, "phone": None, "customer_id": -1}),
        Target(inquiries, "customer_id"),
    ]


def test_erase_deletes_or_anonymizes_across_tables(spark, schema, targets):
    customers, orders, inquiries = [t.table for t in targets]
    log = f"{schema}.erasure_log"
    dry = erase_subjects(spark, targets, [1, 3, 999], request_id="REQ-1", dry_run=True)
    assert dry == {"request_id": "REQ-1", "subjects": 3, "tables": {customers: 2, orders: 2, inquiries: 2}, "executed": False}
    assert spark.table(customers).count() == 3
    done = erase_subjects(spark, targets, [1, 3, 999], request_id="REQ-1", log_table=log)
    assert done["executed"] is True
    assert_df_equal(spark.table(customers), [(2, "佐藤", "b@example.com")])
    # 受注は行と金額を残し、個人を特定できる列だけを消す。他の顧客と、顧客なしの行には触れない
    assert_df_equal(spark.table(orders), [(10, -1, None, None, 100), (11, -1, None, None, 200), (12, 2, "佐藤", "080", 300), (13, None, None, None, 400)])
    assert spark.table(inquiries).count() == 0
    assert verify_erased(spark, targets, [1, 3, 999]) == {}
    assert_df_equal(spark.table(log), [("REQ-1", customers, "delete", 2, 3), ("REQ-1", orders, "anonymize", 2, 3), ("REQ-1", inquiries, "delete", 2, 3)], columns=["request_id", "table_name", "action", "rows", "subjects"])
    assert "1" not in [str(v) for r in spark.table(log).collect() for v in (r["request_id"], r["table_name"])]  # 対象者の ID は記録に残さない
    # 同じ依頼をもう一度流しても、何も変わらない
    versions = {t.table: spark.sql(f"DESCRIBE HISTORY {t.table}").count() for t in targets}
    again = erase_subjects(spark, targets, [1, 3, 999], request_id="REQ-1", log_table=log)
    assert again["tables"] == {customers: 0, orders: 0, inquiries: 0}
    assert {t.table: spark.sql(f"DESCRIBE HISTORY {t.table}").count() for t in targets} == versions
    assert spark.table(log).count() == 3


def test_subject_ids_as_dataframe_and_verification_finds_leftovers(spark, targets):
    customers, orders, inquiries = [t.table for t in targets]
    ids = spark.createDataFrame([(2,), (2,), (None,)], "id bigint")
    assert find_subjects(spark, targets, ids) == {customers: 1, orders: 1, inquiries: 0}
    erase_subjects(spark, targets[:1], ids, request_id="REQ-2")  # 登録が 1 つ足りない場合
    assert verify_erased(spark, targets, ids) == {orders: 1}  # 残っている表が分かる
    # 削除しても、古い版には残っている（物理的に消すには purge が必要）
    assert spark.read.option("versionAsOf", 1).table(customers).filter("customer_id = 2").count() == 1
    assert purge_statements(targets[:2]) == [
        f"REORG TABLE {customers} APPLY (PURGE)", f"VACUUM {customers} RETAIN 168 HOURS",
        f"REORG TABLE {orders} APPLY (PURGE)", f"VACUUM {orders} RETAIN 168 HOURS",
    ]
    # VACUUM は実行して確かめる。REORG ... APPLY (PURGE) は、ローカルの delta-spark 4.0.0 と PySpark 4.0.1 の組み合わせでは
    # 実行時エラー（内部の API の不一致）になるため、文の形だけを確かめる
    for statement in purge_statements(targets[:1], retention_hours=240):
        if statement.startswith("VACUUM"):
            spark.sql(statement)
    assert spark.table(customers).count() == 2
    with pytest.raises(ErasureError):
        purge_statements(targets, retention_hours=0)


def test_invalid_registry_and_requests_are_rejected(spark, targets):
    for kwargs in [
        dict(table="t", subject_col="id"), dict(table="s.t; DROP", subject_col="id"), dict(table="s.t", subject_col="a b"), dict(table="s.t", subject_col="id", mode="hide"),
        dict(table="s.t", subject_col="id", mode="anonymize"), dict(table="s.t", subject_col="id", anonymize={"x": None}),
        dict(table="s.t", subject_col="id", mode="anonymize", anonymize={"bad col": None}), dict(table="s.t", subject_col="id", mode="anonymize", anonymize={"x": [1]}),
    ]:
        with pytest.raises(ErasureError):
            Target(**kwargs)
    for kwargs in [dict(subject_ids=[1], request_id="bad id!"), dict(subject_ids=[], request_id="R"), dict(subject_ids=[None], request_id="R")]:
        with pytest.raises(ErasureError):
            erase_subjects(spark, targets, **kwargs)
    with pytest.raises(ErasureError, match="登録されていません"):
        erase_subjects(spark, [], [1], request_id="R")
    with pytest.raises(ErasureError, match="2 回"):
        erase_subjects(spark, [targets[0], targets[0]], [1], request_id="R")
    with pytest.raises(ErasureError, match="列 nope"):
        erase_subjects(spark, [Target(targets[0].table, "nope")], [1], request_id="R")
    with pytest.raises(ErasureError, match="1 つだけ"):
        erase_subjects(spark, targets, spark.createDataFrame([(1, 2)], "a int, b int"), request_id="R")
    assert spark.table(targets[0].table).count() == 3  # 失敗しても変わらない
    # 値に引用符が入っていても、文が壊れない
    quoted = Target(targets[1].table, "customer_id", mode="anonymize", anonymize={"shipping_name": "削除済み' OR '1'='1"})
    erase_subjects(spark, [quoted], [2], request_id="R")
    assert spark.table(targets[1].table).filter("customer_id = 2").collect()[0]["shipping_name"] == "削除済み' OR '1'='1"
    assert spark.table(targets[1].table).filter("shipping_name LIKE '削除済み%'").count() == 1


def test_pseudonymize_is_keyed_stable_and_null_safe(spark):
    df = spark.createDataFrame([(1, "a@example.com", "090"), (2, "a@example.com", None), (3, "b@example.com", "090")], "id int, email string, phone string")
    key = "k" * 32
    out = {r["id"]: (r["email"], r["phone"]) for r in pseudonymize(df, ["email", "phone"], secret=key).collect()}
    assert out[1][0] == out[2][0] != out[3][0] and out[1][1] == out[3][1] and out[2][1] is None  # 同じ値は同じ結果、NULL は NULL
    assert all(len(v) == 64 and v != "a@example.com" for v in (out[1][0], out[1][1]))
    assert out[1][0] != out[1][1]
    other = {r["id"]: r["email"] for r in pseudonymize(df, ["email"], secret="x" * 32).collect()}
    assert other[1] != out[1][0]  # 鍵が違えば結果も違う
    import hashlib

    assert out[1][0] != hashlib.sha256(b"a@example.com").hexdigest()  # 鍵なしのハッシュとは一致しない
    assert out[1][0] == hashlib.sha256(f"{key}|a@example.com|{key}".encode()).hexdigest()
    for kwargs in [dict(columns=["email"], secret="short"), dict(columns=["missing"], secret=key), dict(columns=[], secret=key)]:
        with pytest.raises(ErasureError):
            pseudonymize(df, **kwargs)
