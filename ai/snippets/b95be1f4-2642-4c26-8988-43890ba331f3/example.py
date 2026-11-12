"""point_in_time_join の使用例: 解約予測の学習データを、リークなしで作る。"""
from pyspark.sql import SparkSession

from point_in_time_join import build_training_set, check_no_leakage

spark = SparkSession.builder.getOrCreate()

# ラベル: 顧客ごとの「この時点から 30 日以内に解約したか」
labels = spark.table("prod_ml.churn.labels").select("customer_id", "as_of", "churned")

training = build_training_set(
    labels,
    {
        # 利用状況は毎日更新される。3 日より古い値は使わない
        "usage": {"df": spark.table("prod_ml.features.usage_daily"), "keys": ["customer_id"], "time": "computed_at", "max_age_seconds": 3 * 86400},
        # 契約の属性は変更のたびに 1 行（古くても、その時点で有効だった値を使う）
        "plan": {"df": spark.table("prod_ml.features.plan_changes"), "keys": ["customer_id"], "time": "changed_at"},
        # 問い合わせの集計は、同じ時刻の値を使わない（その時刻の集計が確定しているとは限らないため）
        "support": {"df": spark.table("prod_ml.features.support_hourly"), "keys": ["customer_id"], "time": "window_end", "include_equal": False},
    },
    label_time="as_of",
)
leaks = check_no_leakage(training, "as_of", ["usage_computed_at", "plan_changed_at", "support_window_end"])
assert not any(leaks.values()), leaks

training.drop("usage_computed_at", "plan_changed_at", "support_window_end").write.mode("overwrite").saveAsTable("prod_ml.churn.training_set")
