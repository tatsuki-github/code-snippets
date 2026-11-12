import datetime
from decimal import Decimal

import pytest

pytest.importorskip("pyspark")

import dlt_pipeline  # noqa: E402
from conftest import assert_df_equal  # noqa: E402
from dq_checks import apply_rules  # noqa: E402

BRONZE = "order_id string, customer_id string, shop_id string, amount string, status string, ordered_at string, _ingested_at timestamp, _source_file string"
ROWS = [
    ("1", "10", "3", "1,200", " PAID ", "2026-03-31 15:30:00", None, "a.json"),  # 日本時間では 4/1
    ("2", "10", "3", "¥800", "shipped", "2026-04-01 01:00:00", None, "a.json"),
    ("3", "11", None, "500", "new", "2026-04-01 02:00:00", None, "a.json"),  # 店舗なし → 警告だけ
    ("4", "12", "3", "900", "cancelled", "2026-04-01 03:00:00", None, "a.json"),  # 集計から除く
    ("x", "12", "3", "100", "paid", "2026-04-01 03:00:00", None, "a.json"),  # order_id が数値でない
    ("5", "12", "3", "-1", "paid", "2026-04-01 03:00:00", None, "a.json"),  # 金額が負
    ("6", "12", "3", "100", "unknown", "2026-04-01 03:00:00", None, "a.json"),  # 状態が不正
    ("7", "12", "3", "100", "paid", "yesterday", None, "a.json"),  # 日時が不正
]


class FakeDlt:
    """dlt モジュールの代わり。定義されたテーブル・検査・apply_changes を記録し、read / read_stream は登録済みの関数を呼ぶ。"""

    def __init__(self):
        self.tables, self.expectations, self.streaming_tables, self.changes = {}, {}, [], []

    def table(self, name=None, **kwargs):
        def decorate(fn):
            self.tables[name or fn.__name__] = (fn, kwargs)
            pending = getattr(fn, "_expectations", [])
            self.expectations[name or fn.__name__] = pending
            return fn

        return decorate

    def _expect(self, kind):
        def outer(rules):
            def decorate(fn):
                fn._expectations = [*getattr(fn, "_expectations", []), (kind, dict(rules))]
                return fn

            return decorate

        return outer

    def expect_all(self, rules):
        return self._expect("warn")(rules)

    def expect_all_or_drop(self, rules):
        return self._expect("drop")(rules)

    def read(self, name):
        return self._materialize(name)

    read_stream = read

    def _materialize(self, name):
        fn, _ = self.tables[name]
        df = fn()
        for kind, rules in self.expectations[name]:
            if kind == "drop":  # 実際のパイプラインと同じく、条件を満たさない行を落とす
                for condition in rules.values():
                    df = df.filter(condition)
        return df

    def create_streaming_table(self, **kwargs):
        self.streaming_tables.append(kwargs)

    def apply_changes(self, **kwargs):
        self.changes.append(kwargs)


@pytest.fixture()
def pipeline(spark):
    fake = FakeDlt()
    bronze = spark.createDataFrame(ROWS, BRONZE)
    dlt_pipeline.build(fake, spark, orders_path="/landing/orders", customers_path="/landing/customers", read_source=lambda *_args: bronze.drop("_ingested_at", "_source_file"))
    # ローカルにはファイルのメタデータがないので、取り込み列の付与だけ差し替える
    fake.tables["orders_bronze"] = (lambda: bronze, fake.tables["orders_bronze"][1])
    return fake


def test_tables_expectations_and_scd2_are_declared(pipeline):
    assert list(pipeline.tables) == ["orders_bronze", "orders_silver", "orders_quarantine", "customers_bronze", "daily_sales"]
    assert {name: kwargs["table_properties"]["quality"] for name, (_, kwargs) in pipeline.tables.items()} == {"orders_bronze": "bronze", "orders_silver": "silver", "orders_quarantine": "quarantine", "customers_bronze": "bronze", "daily_sales": "gold"}
    kinds = {kind: sorted(rules) for kind, rules in pipeline.expectations["orders_silver"]}
    assert kinds == {"warn": ["has_shop"], "drop": ["amount_in_range", "customer_id_not_null", "order_id_not_null", "ordered_at_parsed", "status_in_set"]}
    assert pipeline.streaming_tables == [{"name": "customers_history", "comment": "顧客の履歴（SCD Type 2）", "table_properties": {"quality": "silver"}}]
    (change,) = pipeline.changes
    assert change["target"] == "customers_history" and change["source"] == "customers_bronze" and change["keys"] == ["customer_id"] and change["stored_as_scd_type"] == 2
    assert "op" in change["except_column_list"]


def test_silver_keeps_only_valid_rows_and_quarantine_gets_the_rest(pipeline):
    silver = pipeline.read("orders_silver")
    assert_df_equal(
        silver,
        [(1, 10, 3, Decimal("1200"), "paid", datetime.date(2026, 4, 1)), (2, 10, 3, Decimal("800"), "shipped", datetime.date(2026, 4, 1)), (3, 11, None, Decimal("500"), "new", datetime.date(2026, 4, 1)), (4, 12, 3, Decimal("900"), "cancelled", datetime.date(2026, 4, 1))],
        columns=["order_id", "customer_id", "shop_id", "amount", "status", "order_date"],
    )
    quarantine = pipeline.read("orders_quarantine")
    assert quarantine.count() == 4
    assert silver.count() + quarantine.count() == len(ROWS)  # どの行も、どちらか一方に入る
    # DLT の条件と、dq_checks.apply_rules の判定が一致する
    checked = apply_rules(dlt_pipeline.shape_orders(pipeline.read("orders_bronze")), dlt_pipeline.ORDER_RULES)
    assert checked.filter("size(_dq_failed) = 0").count() == silver.count()


def test_gold_aggregates_by_jst_date_and_shop(pipeline):
    assert_df_equal(pipeline.read("daily_sales"), [(datetime.date(2026, 4, 1), 3, 2, Decimal("2000"), 1), (datetime.date(2026, 4, 1), None, 1, Decimal("500"), 1)])


def test_module_import_does_not_define_pipeline_without_dlt():
    assert not hasattr(dlt_pipeline, "_dlt")
