"""Structured Streaming から Delta Lake への書き込み（PySpark）: マイクロバッチごとの upsert、複数の表への冪等な追記、重複の除去。

ストリームは「少なくとも 1 回」処理される。バッチの書き込み後・チェックポイントの記録前に落ちると、同じバッチがもう一度流れる。
- upsert_stream: マイクロバッチごとに、キーの最新 1 行へまとめて MERGE する。値が変わったときだけ更新するので、
  同じバッチが再度流れても結果は変わらない
- append_batch: 追記は、アプリ ID とバッチ ID で冪等にする（Delta の txnAppId / txnVersion）。1 つのバッチから
  複数の表へ書く場合に、途中で落ちても二重に入らない
- dedupe_events: イベント ID の重複を、ウォーターマークの範囲内で除く（状態を際限なく持たない）
- run_to_completion: たまっている分を処理して終了を待ち、失敗を例外として伝える
Databricks（DBR 13.3 以上）と、ローカルの PySpark 3.5 以上 + delta-spark で動く。
"""
from __future__ import annotations

import re
from typing import Any, Callable, Sequence

from pyspark.sql import DataFrame

from delta_merge import upsert

_APP = re.compile(r"^[A-Za-z0-9_.:-]{1,100}$")


class StreamError(ValueError):
    """ストリームの設定の誤り。"""


def append_batch(batch: DataFrame, target: str, *, app_id: str, batch_id: int, merge_schema: bool = False) -> None:
    """マイクロバッチを表へ追記する。同じ app_id と batch_id の書き込みは、2 回目以降は何もしない。

    app_id は「ストリーム × 書き込み先」ごとに変える（同じ app_id を別の表やストリームで使い回さない）。
    チェックポイントを消してやり直すと batch_id が 0 に戻るので、そのときは app_id も変える。
    """
    if not _APP.match(app_id):
        raise StreamError(f"app_id が不正です（英数字と _ . : - で 100 文字以内）: {app_id!r}")
    if not isinstance(batch_id, int) or batch_id < 0:
        raise StreamError(f"batch_id が不正です: {batch_id!r}")
    writer = batch.write.format("delta").mode("append").option("txnAppId", app_id).option("txnVersion", batch_id)
    if merge_schema:
        writer = writer.option("mergeSchema", "true")
    writer.saveAsTable(target)


def upsert_stream(
    stream: DataFrame,
    target: str,
    keys: Sequence[str],
    checkpoint: str,
    *,
    order_by: Sequence[str] | str,
    delete_when: str | None = None,
    drop_cols: Sequence[str] = (),
    ignore_changes_in: Sequence[str] = (),
    partition_by: Sequence[str] = (),
    available_now: bool = True,
    before_merge: Callable[[DataFrame, int], DataFrame] | None = None,
    after_merge: Callable[[DataFrame, int, dict], None] | None = None,
    query_name: str | None = None,
):
    """ストリームを、キーで upsert しながら Delta の表へ書く。戻り値は StreamingQuery。

    order_by: 同じキーが 1 つのバッチに複数あるとき、最新を決める列（イベントの日時・連番）。必須
      （ストリームでは同じキーの変更が続けて届くので、決め方がないと結果が実行のたびに変わる）。
    before_merge: バッチごとの前処理（整形・検査）。(batch, batch_id) を受け取り、MERGE する DataFrame を返す。
    after_merge: MERGE の後に呼ぶ処理（件数の記録・別の表への追記など）。(batch, batch_id, metrics) を受け取る。
      ここで別の表へ追記するときは append_batch を使う（再実行で二重に入らないように）。
    表より古い変更が後から届いても、そのまま上書きされる。順序を守る必要がある場合は、ignore の条件ではなく
    before_merge で「表の値より新しい行だけ」に絞る。
    """
    if not stream.isStreaming:
        raise StreamError("ストリーミングの DataFrame を渡してください")
    if not checkpoint.strip():
        raise StreamError("checkpoint を指定してください")
    if not order_by:
        raise StreamError("order_by を指定してください（同じキーの最新を決める列）")
    for c in keys:
        if c not in stream.columns:
            raise StreamError(f"キーの列がありません: {c}")

    def process(batch: DataFrame, batch_id: int) -> None:
        spark = batch.sparkSession
        df = before_merge(batch, batch_id) if before_merge else batch
        metrics = upsert(spark, df, target, keys, order_by=order_by, delete_when=delete_when, drop_cols=drop_cols, ignore_changes_in=ignore_changes_in, partition_by=partition_by)
        if after_merge:
            after_merge(df, batch_id, metrics)

    writer = stream.writeStream.foreachBatch(process).option("checkpointLocation", checkpoint)
    if query_name:
        writer = writer.queryName(query_name)
    writer = writer.trigger(availableNow=True) if available_now else writer.trigger(processingTime="1 minute")
    return writer.start()


def dedupe_events(stream: DataFrame, id_cols: Sequence[str], event_time: str, *, delay: str = "1 hour") -> DataFrame:
    """イベント ID の重複を除く（同じイベントが再送される取り込み元向け）。

    delay: どれだけ遅れた再送まで重複として検出するか。これより遅れて届いたイベントは、重複かどうかを判定できない
    （状態を捨てているため）。長くするほど、保持する状態が増える。
    """
    if not stream.isStreaming:
        raise StreamError("ストリーミングの DataFrame を渡してください")
    if not re.match(r"^\d+ (second|minute|hour|day)s?$", delay):
        raise StreamError(f"delay の書式が不正です（例: '10 minutes'）: {delay!r}")
    missing = [c for c in [*id_cols, event_time] if c not in stream.columns]
    if missing or not id_cols:
        raise StreamError(f"列がありません: {missing or 'id_cols が空'}")
    return stream.withWatermark(event_time, delay).dropDuplicatesWithinWatermark(list(id_cols))


def run_to_completion(query: Any, *, timeout_seconds: float | None = None) -> dict[str, Any]:
    """ストリームの終了を待つ（availableNow のストリーム向け）。失敗していれば、その例外を投げる。

    戻り値: {'batches', 'last_batch_id'}（データのあったバッチの数と、最後のバッチ ID）。
    行数は返さない（1 つのバッチの中で入力を複数回読むと、進捗の numInputRows が実際より多く数えられるため）。
    件数が必要な場合は、upsert_stream の after_merge で受け取る metrics を記録する。
    timeout_seconds を過ぎても終わらなければ、止めてから TimeoutError。
    """
    finished = query.awaitTermination(timeout_seconds) if timeout_seconds is not None else query.awaitTermination() or True
    if finished is False:
        query.stop()
        raise TimeoutError(f"ストリームが {timeout_seconds} 秒以内に終わりませんでした（止めました）")
    error = query.exception()
    if error is not None:
        raise error
    progress = list(query.recentProgress)
    return {"batches": len([p for p in progress if p["numInputRows"] > 0]), "last_batch_id": progress[-1]["batchId"] if progress else None}
