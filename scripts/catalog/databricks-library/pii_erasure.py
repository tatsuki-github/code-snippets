"""個人情報の削除依頼への対応と仮名化（PySpark + Delta Lake）。

- erase_subjects: 登録した表すべてから、対象者の行を削除する（または個人を特定する列だけを消す）。
  表ごとの件数を記録の表へ残す（対象者の ID はハッシュで残し、平文では持たない）
- verify_erased: 現在の版に、対象者の行が残っていないことを確かめる
- purge_statements: 古い版のファイルに残ったデータを物理的に消すための文（REORG ... PURGE と VACUUM）を作る
- pseudonymize: 列を鍵つきのハッシュに置き換える（結合や集計には使えるが、元の値には戻せない）
DELETE しただけでは、古い版のファイルにデータが残る（タイムトラベルで読める）。物理的に消えるのは、VACUUM の保持期間を過ぎてから。
上流（Bronze）から消さないと、作り直しのたびに下流へ戻ってくる。登録には、Bronze から Gold までの表をすべて入れる。
法的な要件（期限・例外・証跡の残し方）は、利用先で確認する（法務の助言ではない）。
Databricks（DBR 13 以上）と、ローカルの PySpark 3.5 以上 + delta-spark で動く。
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Mapping, Sequence

from delta.tables import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F

_NAME = re.compile(r"^`?[A-Za-z_][A-Za-z0-9_]*`?(\.`?[A-Za-z_][A-Za-z0-9_]*`?){1,2}$")
_COL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
_REQUEST = re.compile(r"^[A-Za-z0-9_.:-]{1,100}$")
MIN_RETENTION_HOURS = 168


class ErasureError(ValueError):
    """登録・指定の誤り。"""


@dataclass(frozen=True)
class Target:
    """削除の対象になる表。"""

    table: str
    subject_col: str  # 対象者の ID を持つ列
    mode: str = "delete"  # 'delete': 行ごと削除 / 'anonymize': 行は残し、anonymize の列だけを消す（集計を保ちたい表）
    anonymize: Mapping[str, Any] = field(default_factory=dict)  # {列名: 置き換える値（None なら NULL）}

    def __post_init__(self) -> None:
        if not isinstance(self.table, str) or not _NAME.match(self.table):
            raise ErasureError(f"表名が不正です: {self.table!r}")
        if not _COL.match(self.subject_col):
            raise ErasureError(f"列名が不正です: {self.subject_col!r}")
        if self.mode not in ("delete", "anonymize"):
            raise ErasureError(f"mode は delete / anonymize のいずれかです: {self.mode!r}")
        if self.mode == "anonymize" and not self.anonymize:
            raise ErasureError(f"{self.table}: anonymize に、消す列を指定してください")
        if self.mode == "delete" and self.anonymize:
            raise ErasureError(f"{self.table}: mode='delete' のときは anonymize を指定しません")
        for c, v in self.anonymize.items():
            if not _COL.match(c):
                raise ErasureError(f"列名が不正です: {c!r}")
            if v is not None and not isinstance(v, (str, int, float, bool)):
                raise ErasureError(f"{self.table}.{c}: 置き換える値は文字列・数値・真偽値・None にしてください")


def _ids(spark: SparkSession, subject_ids: "Sequence[Any] | DataFrame") -> DataFrame:
    """対象者の ID を、列 _subject の DataFrame にする（文字列にそろえ、重複と NULL を除く）。"""
    if isinstance(subject_ids, DataFrame):
        if len(subject_ids.columns) != 1:
            raise ErasureError("対象者の DataFrame は、ID の列 1 つだけにしてください")
        df = subject_ids.select(F.col(subject_ids.columns[0]).cast("string").alias("_subject"))
    else:
        values = [str(v) for v in subject_ids if v is not None]
        if not values:
            raise ErasureError("対象者の ID が空です")
        df = spark.createDataFrame([(v,) for v in values], "_subject string")
    return df.filter(F.col("_subject").isNotNull()).distinct()


def _literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return repr(value)
    return "'" + str(value).replace("\\", "\\\\").replace("'", "\\'") + "'"


def find_subjects(spark: SparkSession, targets: Sequence[Target], subject_ids: "Sequence[Any] | DataFrame") -> dict[str, int]:
    """表ごとに、対象者の行が何行あるかを返す（削除の前の確認と、削除の後の検証に使う）。"""
    ids = _ids(spark, subject_ids)
    out: dict[str, int] = {}
    for t in targets:
        df = spark.table(t.table)
        if t.subject_col not in df.columns:
            raise ErasureError(f"{t.table} に列 {t.subject_col} がありません")
        matched = df.join(ids, df[t.subject_col].cast("string") == ids["_subject"], "left_semi")
        if t.mode == "anonymize":
            # 既に消してある行は数えない（指定の値になっていない列が 1 つでもある行だけ）
            remaining = F.lit(False)
            for c, v in t.anonymize.items():
                remaining = remaining | (F.col(c).isNotNull() if v is None else ~F.col(c).eqNullSafe(F.lit(v)))
            matched = matched.filter(remaining)
        out[t.table] = matched.count()
    return out


def erase_subjects(
    spark: SparkSession,
    targets: Sequence[Target],
    subject_ids: "Sequence[Any] | DataFrame",
    *,
    request_id: str,
    log_table: str | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    """登録した表すべてから、対象者のデータを消す。

    戻り値: {'request_id', 'subjects', 'tables': {表: 件数}, 'executed'}。dry_run では件数だけを返す。
    log_table を渡すと、依頼ごと・表ごとの件数を追記する（対象者の ID は残さない。人数だけ）。
    同じ依頼をもう一度実行しても、消す行がなければ何も起きない（記録は追記される）。
    1 つの表で失敗したら、そこで例外にする（どの表まで終わったかは、記録の表で分かる）。
    """
    if not _REQUEST.match(request_id):
        raise ErasureError(f"request_id が不正です: {request_id!r}")
    if not targets:
        raise ErasureError("対象の表が登録されていません")
    names = [t.table.lower() for t in targets]
    if len(set(names)) != len(names):
        raise ErasureError("同じ表が 2 回登録されています")
    ids = _ids(spark, subject_ids)
    subjects = ids.count()
    if subjects == 0:
        raise ErasureError("対象者の ID が空です")
    counts = find_subjects(spark, targets, ids.select("_subject"))
    result = {"request_id": request_id, "subjects": subjects, "tables": counts, "executed": False}
    if dry_run:
        return result
    for t in targets:
        if counts[t.table] == 0:
            continue
        merge = DeltaTable.forName(spark, t.table).alias("t").merge(ids.alias("s"), f"CAST(t.`{t.subject_col}` AS STRING) = s._subject")
        if t.mode == "delete":
            merge.whenMatchedDelete().execute()
        else:
            merge.whenMatchedUpdate(set={c: _literal(v) for c, v in t.anonymize.items()}).execute()
        if log_table:
            row = spark.createDataFrame([(request_id, t.table, t.mode, counts[t.table], subjects)], "request_id string, table_name string, action string, rows long, subjects long")
            row.withColumn("executed_at", F.current_timestamp()).write.format("delta").mode("append").saveAsTable(log_table)
    result["executed"] = True
    return result


def verify_erased(spark: SparkSession, targets: Sequence[Target], subject_ids: "Sequence[Any] | DataFrame") -> dict[str, int]:
    """対象者のデータが残っている表と件数を返す（空なら、現在の版には残っていない）。古い版のファイルは別（purge_statements）。"""
    return {table: n for table, n in find_subjects(spark, targets, subject_ids).items() if n}


def purge_statements(targets: Sequence[Target], *, retention_hours: int = MIN_RETENTION_HOURS) -> list[str]:
    """古い版のファイルに残ったデータを、物理的に消すための文を返す（表ごとに REORG と VACUUM）。

    REORG ... APPLY (PURGE): 削除の印（削除ベクトル）だけで消してある行を、ファイルを書き直して取り除く。
    VACUUM: 保持期間より古い、参照されなくなったファイルを消す。保持期間（既定 7 日）を過ぎるまでは、
    タイムトラベルで読める。期限のある削除依頼では、DELETE から VACUUM までの日数を見込んで実行する。
    """
    if retention_hours < MIN_RETENTION_HOURS:
        raise ErasureError(f"retention_hours は {MIN_RETENTION_HOURS}（7 日）以上にしてください（短くすると、実行中の読み取りが失敗しうる）")
    statements = []
    for t in targets:
        statements += [f"REORG TABLE {t.table} APPLY (PURGE)", f"VACUUM {t.table} RETAIN {int(retention_hours)} HOURS"]
    return statements


def pseudonymize(df: DataFrame, columns: Sequence[str], *, secret: str) -> DataFrame:
    """列を、鍵つきのハッシュ（SHA-256 の 16 進文字列）に置き換える。同じ値は同じ結果になるので、結合と集計に使える。

    secret: 16 文字以上の秘密の値（Databricks のシークレットから取得する。コードやノートブックに書かない）。
    鍵なしのハッシュは、電話番号や会員番号のように取りうる値が少ないと、総当たりで元の値が分かる。
    NULL は NULL のまま。鍵を変えると結果も変わる（鍵を失うと、同じ値かどうかを比べられなくなる）。
    """
    if not isinstance(secret, str) or len(secret) < 16:
        raise ErasureError("secret は 16 文字以上にしてください")
    for c in columns:
        if not _COL.match(c) or c not in df.columns:
            raise ErasureError(f"列がありません、または名前が不正です: {c!r}")
    if not columns:
        raise ErasureError("columns を指定してください")
    out = df
    for c in columns:
        # 値の前後に鍵を置く（HMAC の代わり。長さ拡張で別の値のハッシュを作られないようにする）
        out = out.withColumn(c, F.when(F.col(c).isNotNull(), F.sha2(F.concat(F.lit(secret), F.lit("|"), F.col(c).cast("string"), F.lit("|"), F.lit(secret)), 256)))
    return out
