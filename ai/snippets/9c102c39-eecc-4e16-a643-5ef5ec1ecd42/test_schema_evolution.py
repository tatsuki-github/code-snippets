import pytest

pytest.importorskip("pyspark")
pytest.importorskip("delta")

from pyspark.sql import types as T  # noqa: E402

from conftest import assert_df_equal  # noqa: E402
from schema_evolution import Change, SchemaError, apply_schema, check_contract, diff_schema, is_widening, plan_changes, rename_column  # noqa: E402


def kinds(changes):
    return sorted((c.kind, c.path) for c in changes)


def test_diff_classifies_safe_and_breaking_changes(spark):  # DDL 文字列の解析に SparkSession が必要
    current = "id INT NOT NULL, name STRING, amount DECIMAL(12,0), score FLOAT, old STRING, address STRUCT<city: STRING, zip: STRING>, at DATE"
    expected = "ID BIGINT, name STRING NOT NULL, amount DECIMAL(14,2), score DOUBLE, address STRUCT<city: STRING, pref: STRING>, at STRING, added INT, required INT NOT NULL"
    changes = diff_schema(current, expected)
    assert kinds(changes) == [
        ("add_column", "added"), ("add_column", "address.pref"), ("add_not_null", "name"), ("add_not_null", "required"),
        ("change_type", "at"), ("drop_column", "address.zip"), ("drop_column", "old"), ("drop_not_null", "ID"),
        ("widen_type", "ID"), ("widen_type", "amount"), ("widen_type", "score"),
    ]
    assert [c.safe for c in changes if c.path == "ID"] == [True, True]
    assert diff_schema("a INT, b STRING", "B STRING, A INT") == []  # 順序と大文字小文字の違いは無視する
    assert diff_schema(T.StructType([T.StructField("a", T.IntegerType())]), "a INT") == []


def test_is_widening_rules():
    D = T.DecimalType
    yes = [(T.ByteType(), T.LongType()), (T.IntegerType(), T.LongType()), (T.ShortType(), T.IntegerType()), (T.FloatType(), T.DoubleType()), (D(10, 2), D(12, 2)), (D(10, 2), D(12, 4)), (D(10, 0), D(11, 0))]
    no = [(T.LongType(), T.IntegerType()), (T.IntegerType(), T.IntegerType()), (T.DoubleType(), T.FloatType()), (T.IntegerType(), T.StringType()), (T.StringType(), T.IntegerType()), (D(10, 2), D(10, 4)), (D(10, 2), D(12, 0)), (D(10, 2), D(9, 2)), (T.IntegerType(), T.DoubleType()), (T.DateType(), T.TimestampType())]
    assert all(is_widening(a, b) for a, b in yes) and not any(is_widening(a, b) for a, b in no)


def test_plan_emits_statements_for_safe_changes_and_blocks_the_rest(spark):
    changes = diff_schema("id INT NOT NULL, old STRING, at DATE, s STRUCT<a: INT>", "id BIGINT, at STRING, added INT, s STRUCT<a: INT, b: STRING>, req INT NOT NULL")
    plan = plan_changes("c.s.t", changes)
    assert plan["statements"] == [
        "ALTER TABLE c.s.t ADD COLUMNS (`added` int, `s`.`b` string)",
        "ALTER TABLE c.s.t SET TBLPROPERTIES ('delta.enableTypeWidening' = 'true')",
        "ALTER TABLE c.s.t ALTER COLUMN `id` TYPE bigint",
        "ALTER TABLE c.s.t ALTER COLUMN `id` DROP NOT NULL",
    ]
    assert sorted((b["change"].kind, b["change"].path) for b in plan["blocked"]) == [("add_not_null", "req"), ("change_type", "at"), ("drop_column", "old")]
    dropped = plan_changes("s.t", [Change("drop_column", "old", "string", None)], allow_drop=True)
    assert dropped["blocked"] == [] and dropped["statements"][-1] == "ALTER TABLE s.t DROP COLUMN `old`" and "columnMapping.mode" in dropped["statements"][0]
    for table in ["t", "s.t; DROP TABLE x", "a.b.c.d", ""]:
        with pytest.raises(SchemaError):
            plan_changes(table, [])
    with pytest.raises(SchemaError):
        plan_changes("s.t", [Change("add_column", "bad name", None, "int")])


def test_apply_safe_changes_keeps_data(spark, schema):
    table = f"{schema}.orders"
    spark.sql(f"CREATE TABLE {table} (id INT NOT NULL, amount DECIMAL(12,0), s STRUCT<a: INT>) USING delta")
    spark.sql(f"INSERT INTO {table} VALUES (1, 100, named_struct('a', 1)), (2147483647, 999999999999, NULL)")
    expected = "id BIGINT, amount DECIMAL(14,2), s STRUCT<a: INT, b: STRING>, coupon STRING"
    dry = apply_schema(spark, table, expected, dry_run=True)
    assert not dry["executed"] and len(dry["statements"]) == 5 and spark.table(table).schema.simpleString() == "struct<id:int,amount:decimal(12,0),s:struct<a:int>>"
    done = apply_schema(spark, table, expected)
    assert done["executed"] and done["blocked"] == []
    assert spark.table(table).schema.simpleString() == "struct<id:bigint,amount:decimal(14,2),s:struct<a:int,b:string>,coupon:string>"
    spark.sql(f"INSERT INTO {table} VALUES (3000000000, 1.25, named_struct('a', 2, 'b', 'x'), 'SPRING')")  # 広げた型に入る値
    rows = sorted((r["id"], str(r["amount"]), r["coupon"]) for r in spark.table(table).collect())
    assert rows == [(1, "100.00", None), (2147483647, "999999999999.00", None), (3000000000, "1.25", "SPRING")]
    assert apply_schema(spark, table, expected)["statements"] == []  # 2 回目は何もしない


def test_apply_is_all_or_nothing_when_a_change_is_blocked(spark, schema):
    table = f"{schema}.t"
    spark.sql(f"CREATE TABLE {table} (id INT, old STRING, at DATE) USING delta")
    expected = "id INT, at STRING, added INT"
    with pytest.raises(SchemaError, match="at（change_type）"):
        apply_schema(spark, table, expected)
    assert spark.table(table).columns == ["id", "old", "at"]  # 追加も行われていない
    partial = apply_schema(spark, table, expected, strict=False)
    assert spark.table(table).columns == ["id", "old", "at", "added"]
    assert sorted((b["kind"], b["path"]) for b in partial["blocked"]) == [("change_type", "at"), ("drop_column", "old")]
    apply_schema(spark, table, "id INT, at DATE, added INT", allow_drop=True)  # 明示すれば削除できる
    assert spark.table(table).columns == ["id", "at", "added"]


def test_rename_keeps_values_and_contract_check(spark, schema):
    table = f"{schema}.t"
    spark.sql(f"CREATE TABLE {table} (id INT, ordered_at STRING) USING delta")
    spark.sql(f"INSERT INTO {table} VALUES (1, '2026-04-01')")
    assert len(rename_column(spark, table, "ordered_at", "ordered_at_utc")) == 2
    assert_df_equal(spark.table(table), [(1, "2026-04-01")])
    assert spark.table(table).columns == ["id", "ordered_at_utc"]
    with pytest.raises(SchemaError, match="既にあります"):
        rename_column(spark, table, "ordered_at_utc", "ID")
    with pytest.raises(SchemaError):
        rename_column(spark, table, "id", "bad name")
    df = spark.createDataFrame([(1, "x", 1.5)], "id int, name string, extra double")
    assert check_contract(df, "id INT, name STRING") == []
    assert check_contract(df, "id BIGINT, name STRING, at TIMESTAMP NOT NULL", allow_extra=False) == ["型が違います: id は int（取り決めは bigint）", "列がありません: at（timestamp NOT NULL）", "取り決めにない列があります: extra（double）"]
