import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from conftest import assert_df_equal  # noqa: E402
from delta_recovery import RecoveryError, clone_for_test, current_version, diff_versions, history_summary, restore_table, rollback_on_failure  # noqa: E402


@pytest.fixture()
def tables(spark, schema):
    silver, gold = f"{schema}.silver", f"{schema}.gold"
    spark.sql(f"CREATE TABLE {silver} (id INT, status STRING, amount INT) USING delta")
    spark.sql(f"INSERT INTO {silver} VALUES (1, 'new', 100), (2, 'new', 200), (3, 'paid', 300)")
    spark.sql(f"CREATE TABLE {gold} (status STRING, total BIGINT) USING delta")
    spark.sql(f"INSERT INTO {gold} VALUES ('new', 300), ('paid', 300)")
    return silver, gold


def test_failure_restores_every_table_and_drops_new_ones(spark, schema, tables):
    silver, gold = tables
    created = f"{schema}.created"
    with pytest.raises(RuntimeError, match="boom"):
        with rollback_on_failure(spark, [silver, gold, created]) as before:
            assert before == {silver: 1, gold: 1, created: None}
            spark.sql(f"UPDATE {silver} SET status = 'shipped'")
            spark.sql(f"DELETE FROM {silver} WHERE id = 1")
            spark.sql(f"INSERT OVERWRITE {gold} VALUES ('shipped', 500)")
            spark.sql(f"CREATE TABLE {created} (x INT) USING delta")
            raise RuntimeError("boom")
    assert_df_equal(spark.table(silver), [(1, "new", 100), (2, "new", 200), (3, "paid", 300)])
    assert_df_equal(spark.table(gold), [("new", 300), ("paid", 300)])
    assert not spark.catalog.tableExists(created)
    assert history_summary(spark, silver, 1)[0]["operation"] == "RESTORE"


def test_success_and_untouched_tables_are_left_alone(spark, tables):
    silver, gold = tables
    with rollback_on_failure(spark, [silver, gold]):
        spark.sql(f"UPDATE {silver} SET status = 'paid' WHERE id = 1")
    assert current_version(spark, silver) == 2 and current_version(spark, gold) == 1
    with pytest.raises(ValueError):
        with rollback_on_failure(spark, [silver, gold]):
            spark.sql(f"UPDATE {silver} SET amount = 0")
            raise ValueError("x")
    assert current_version(spark, gold) == 1  # 変わっていない表には RESTORE を記録しない
    assert spark.table(silver).filter("amount = 0").count() == 0 and spark.table(silver).filter("status = 'paid'").count() == 2
    with pytest.raises(RecoveryError):
        with rollback_on_failure(spark, ["bad name; DROP"]):
            pass


def test_restore_validates_and_supports_dry_run(spark, tables):
    silver, _ = tables
    spark.sql(f"DELETE FROM {silver} WHERE id > 1")  # 版 2
    assert restore_table(spark, silver, 1, dry_run=True) == {"table": silver, "from_version": 2, "to_version": 1, "restored": False, "rows_before": 1, "rows_after": 3}
    assert spark.table(silver).count() == 1
    assert restore_table(spark, silver, 1)["restored"] is True and spark.table(silver).count() == 3
    assert restore_table(spark, silver, current_version(spark, silver))["restored"] is False  # 現在の版なら何もしない
    for bad in [-1, 99, "1", 1.5]:
        with pytest.raises(RecoveryError):
            restore_table(spark, silver, bad)


def test_diff_versions_shows_added_removed_and_changed_rows(spark, tables):
    silver, _ = tables
    spark.sql(f"UPDATE {silver} SET status = 'paid', amount = 150 WHERE id = 1")  # 2
    spark.sql(f"DELETE FROM {silver} WHERE id = 2")  # 3
    spark.sql(f"INSERT INTO {silver} VALUES (4, 'new', 400)")  # 4
    spark.sql(f"UPDATE {silver} SET status = status WHERE id = 3")  # 5: 変わらない更新
    diff = diff_versions(spark, silver, 1, 5, ["id"])
    rows = sorted((r["id"], r["status"], r["amount"], r["_change"], r["_changed_columns"]) for r in diff.collect())
    assert rows == [(1, "paid", 150, "changed", ["status", "amount"]), (2, "new", 200, "removed", None), (4, "new", 400, "added", None)]
    assert diff_versions(spark, silver, 5, 5, ["id"]).count() == 0
    assert sorted(r["_change"] for r in diff_versions(spark, silver, 5, 1, ["id"]).collect()) == ["added", "changed", "removed"]  # 逆向き
    for keys in [[], ["id; DROP"]]:
        with pytest.raises(RecoveryError):
            diff_versions(spark, silver, 1, 2, keys)
    summary = history_summary(spark, silver, 10)
    assert [h["version"] for h in summary] == [5, 4, 3, 2, 1, 0]
    assert {h["version"]: (h["rows_written"], h["rows_updated"], h["rows_deleted"]) for h in summary}[3] == (0, 0, 1)


def test_clone_is_independent_of_the_source(spark, schema, tables):
    silver, _ = tables
    clone = f"{schema}.clone"
    spark.sql(f"DELETE FROM {silver} WHERE id = 3")  # 版 2
    clone_for_test(spark, silver, clone, version=1)
    assert spark.table(clone).count() == 3  # 指定した版の内容
    spark.sql(f"UPDATE {clone} SET amount = 0")
    assert spark.table(silver).filter("amount = 0").count() == 0  # 元の表は変わらない
    with pytest.raises(RecoveryError, match="既にあります"):
        clone_for_test(spark, silver, clone)
    clone_for_test(spark, silver, clone, replace=True)
    assert spark.table(clone).count() == 2
