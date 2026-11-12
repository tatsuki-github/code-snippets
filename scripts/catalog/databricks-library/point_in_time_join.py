"""時点を守った結合（point-in-time join）で、機械学習の学習データを作る（PySpark）。

学習データに「予測する時点では、まだ分からなかった値」が混ざると（リーク）、学習時だけ精度が高く、本番で外れるモデルになる。
各ラベルの時点について、「その時点までに分かっていた最新の特徴量」だけを結合する。
- as_of_join: ラベル（エンティティ・時点）に、時点以前で最新の特徴量の行を結合する（有効期間の上限つき）
- build_training_set: 複数の特徴量の表を、同じ規則で順に結合する
- check_no_leakage: 結合した特徴量の時刻が、ラベルの時点より後になっていないことを確かめる
実装は「ラベルと特徴量を縦に並べ、エンティティごとに時刻順で直前の特徴量を引き継ぐ」方式。
不等号の結合（範囲結合）と違って行が掛け合わされないので、特徴量の更新が多くても大きくならない。
Databricks（DBR 13 以上）とローカルの PySpark 3.5 以上で動く。Feature Engineering の機能が使える環境では、そちらを優先する。
"""
from __future__ import annotations

import re
from typing import Mapping, Sequence

from pyspark.sql import DataFrame
from pyspark.sql import Window
from pyspark.sql import functions as F

_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")


class PointInTimeError(ValueError):
    """指定・入力の誤り。"""


def _cols(df: DataFrame, cols: Sequence[str], what: str) -> None:
    for c in cols:
        if not _COL.match(c):
            raise PointInTimeError(f"列名が不正です: {c!r}")
        if c not in df.columns:
            raise PointInTimeError(f"{what}に列がありません: {c}")


def as_of_join(
    labels: DataFrame,
    features: DataFrame,
    keys: Sequence[str],
    *,
    label_time: str,
    feature_time: str,
    max_age_seconds: float | None = None,
    include_equal: bool = True,
    prefix: str = "",
    keep_feature_time: bool = False,
) -> DataFrame:
    """labels の各行に、同じキーで feature_time <= label_time を満たす最新の features の行を結合する。

    max_age_seconds: これより古い特徴量は使わない（NULL にする）。古い値を「最新」として使い続けないため。
    include_equal=False: 同じ時刻の特徴量は使わない（その時刻に確定したかどうか分からない値を除く）。
    prefix: 特徴量の列名に付ける接頭辞（複数の表を結合するときの衝突を避ける）。
    keep_feature_time=True: 使った特徴量の時刻を '<prefix><feature_time>' の列に残す（検証用）。
    該当する特徴量がないラベルも残る（特徴量は NULL）。labels の行数は変わらない。
    同じキー・同じ時刻の特徴量が複数ある場合は、どれが使われるか決まらないので例外にする。
    """
    if not keys:
        raise PointInTimeError("keys を指定してください")
    _cols(labels, [*keys, label_time], "labels")
    _cols(features, [*keys, feature_time], "features")
    if max_age_seconds is not None and max_age_seconds <= 0:
        raise PointInTimeError("max_age_seconds は 0 より大きくしてください")
    if prefix and not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", prefix):
        raise PointInTimeError(f"prefix が不正です: {prefix!r}")
    value_cols = [c for c in features.columns if c not in keys and c != feature_time]
    out_names = {c: f"{prefix}{c}" for c in value_cols}
    time_out = f"{prefix}{feature_time}"
    clash = [n for n in [*out_names.values(), *([time_out] if keep_feature_time else [])] if n in labels.columns]
    if clash:
        raise PointInTimeError(f"特徴量の列名が labels と重なります（prefix を指定する）: {clash}")
    if features.groupBy(*keys, feature_time).count().filter("count > 1").limit(1).count():
        raise PointInTimeError(f"同じキー・同じ {feature_time} の特徴量が複数あります（先に 1 行にまとめる）")

    # ラベルと特徴量を縦に並べる。特徴量は 1 つの struct にまとめ、ラベルの行では NULL にする
    payload = F.struct(F.col(feature_time).cast("timestamp").alias("_ft"), *[F.col(c) for c in value_cols])
    label_struct = F.struct(*[F.col(c) for c in labels.columns])
    feature_type = features.select(payload.alias("p")).schema["p"].dataType
    label_type = labels.select(label_struct.alias("l")).schema["l"].dataType
    label_rows = labels.select(*[F.col(k) for k in keys], F.col(label_time).cast("timestamp").alias("_t"), F.lit(1).alias("_is_label"), label_struct.alias("_label"), F.lit(None).cast(feature_type).alias("_feat"))
    feature_rows = features.select(*[F.col(k) for k in keys], F.col(feature_time).cast("timestamp").alias("_t"), F.lit(0).alias("_is_label"), F.lit(None).cast(label_type).alias("_label"), payload.alias("_feat"))
    stacked = label_rows.unionByName(feature_rows)
    # 同じ時刻では、include_equal なら特徴量を先に並べる（ラベルから見える）。そうでなければラベルを先に並べる
    tie = F.col("_is_label").asc() if include_equal else F.col("_is_label").desc()
    w = Window.partitionBy(*[F.col(k) for k in keys]).orderBy(F.col("_t").asc(), tie).rowsBetween(Window.unboundedPreceding, Window.currentRow)
    filled = stacked.withColumn("_last", F.last("_feat", ignorenulls=True).over(w)).filter("_is_label = 1")
    usable = F.col("_last").isNotNull()
    if max_age_seconds is not None:
        usable = usable & ((F.col("_t").cast("double") - F.col("_last._ft").cast("double")) <= F.lit(float(max_age_seconds)))
    selected = [F.col(f"_label.`{c}`").alias(c) for c in labels.columns]
    selected += [F.when(usable, F.col(f"_last.`{c}`")).alias(out_names[c]) for c in value_cols]
    if keep_feature_time:
        selected.append(F.when(usable, F.col("_last._ft")).alias(time_out))
    return filled.select(*selected)


def build_training_set(labels: DataFrame, feature_tables: Mapping[str, Mapping[str, object]], *, label_time: str) -> DataFrame:
    """複数の特徴量の表を、時点を守って結合する。

    feature_tables: {接頭辞: {'df': DataFrame, 'keys': [...], 'time': 列名, 'max_age_seconds': 秒（任意）}}。
    特徴量の列名は '<接頭辞>_<列名>' になる。各表で使った時刻は '<接頭辞>_<time>' に残る（check_no_leakage で確かめる）。
    """
    out = labels
    for name, spec in feature_tables.items():
        if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
            raise PointInTimeError(f"特徴量の表の名前が不正です: {name!r}")
        missing = [k for k in ("df", "keys", "time") if k not in spec]
        if missing:
            raise PointInTimeError(f"{name}: 指定が足りません: {missing}")
        out = as_of_join(out, spec["df"], spec["keys"], label_time=label_time, feature_time=spec["time"], max_age_seconds=spec.get("max_age_seconds"), include_equal=bool(spec.get("include_equal", True)), prefix=f"{name}_", keep_feature_time=True)  # type: ignore[arg-type]
    return out


def check_no_leakage(training: DataFrame, label_time: str, feature_time_cols: Sequence[str]) -> dict[str, int]:
    """特徴量の時刻がラベルの時点より後になっている行の数を、列ごとに返す（すべて 0 なら正常）。"""
    _cols(training, [label_time, *feature_time_cols], "training")
    if not feature_time_cols:
        raise PointInTimeError("feature_time_cols を指定してください")
    row = training.agg(*[F.sum((F.col(c).cast("timestamp") > F.col(label_time).cast("timestamp")).cast("long")).alias(c) for c in feature_time_cols]).collect()[0]
    return {c: int(row[c] or 0) for c in feature_time_cols}
