"""Amazon SQS の送受信（boto3・公式 SDK 版）。資格情報は既定のチェーン（IAM ロール）。

送信: send_message_batch を 10 件・合計サイズの上限で分割し、Failed のうちサーバー側の失敗だけ再送する。FIFO は MessageGroupId 必須。
受信: ロングポーリング（WaitTimeSeconds 20）のループ。処理中は別スレッドで change_message_visibility を呼んで延長し、
成功分を delete_message_batch で消す。失敗分は消さず、可視性タイムアウト後に再配信させる（DLQ は redrive ポリシーで）。
停止は threading.Event。受信中のロングポーリングは中断できないので、止まるまで最大 wait_time_seconds かかる。
少なくとも 1 回の配信なので、ハンドラーは冪等にする。
"""
from __future__ import annotations

import logging
import os
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Optional

import boto3
from botocore.config import Config

logger = logging.getLogger(__name__)

SQS_BATCH_MAX_ENTRIES = 10
#: 既定の合計サイズの上限。キューの MaximumMessageSize を上げている場合は max_batch_bytes で広げる。
SQS_DEFAULT_MAX_BATCH_BYTES = 256 * 1024


def create_sqs_client(region: Optional[str] = None) -> Any:
    region = region or os.environ.get("AWS_REGION")
    if not region:
        raise ValueError("リージョンを引数か環境変数 AWS_REGION で指定してください")
    # read_timeout はロングポーリング（20 秒）より長くする
    return boto3.client("sqs", region_name=region, config=Config(retries={"mode": "standard"}, read_timeout=30))


@dataclass
class OutgoingMessage:
    body: str
    group_id: Optional[str] = None  # FIFO では必須
    deduplication_id: Optional[str] = None  # FIFO で ContentBasedDeduplication が無効なら必須（5 分間有効）
    delay_seconds: Optional[int] = None  # 標準キューのみ
    attributes: Mapping[str, str] = field(default_factory=dict)


@dataclass
class SendResult:
    sent: int = 0
    failed: list[tuple[OutgoingMessage, str]] = field(default_factory=list)  # (メッセージ, エラーコード)


def sqs_message_size(m: OutgoingMessage) -> int:
    """SQS が数えるサイズ（本文＋属性の名前・型・値）。"""
    return len(m.body.encode("utf-8")) + sum(len(k.encode()) + len(b"String") + len(v.encode()) for k, v in m.attributes.items())


def chunk_sqs_batch(messages: list[OutgoingMessage], max_bytes: int = SQS_DEFAULT_MAX_BATCH_BYTES) -> list[list[OutgoingMessage]]:
    """10 件かつ合計 max_bytes 以下に分ける。1 件で上限を超えるものは ValueError（S3 に置いてキーだけ送る等）。"""
    out: list[list[OutgoingMessage]] = []
    cur: list[OutgoingMessage] = []
    size = 0
    for m in messages:
        s = sqs_message_size(m)
        if s > max_bytes:
            raise ValueError(f"メッセージが {max_bytes} バイトを超えています（{s} バイト）")
        if len(cur) == SQS_BATCH_MAX_ENTRIES or size + s > max_bytes:
            out.append(cur)
            cur, size = [], 0
        cur.append(m)
        size += s
    if cur:
        out.append(cur)
    return out


def _entry(m: OutgoingMessage, entry_id: str, fifo: bool) -> dict[str, Any]:
    if fifo and not m.group_id:
        raise ValueError("FIFO キューには group_id（MessageGroupId）が必要です")
    e: dict[str, Any] = {"Id": entry_id, "MessageBody": m.body}
    if m.attributes:
        e["MessageAttributes"] = {k: {"DataType": "String", "StringValue": v} for k, v in m.attributes.items()}
    if fifo:
        e["MessageGroupId"] = m.group_id
        if m.deduplication_id:
            e["MessageDeduplicationId"] = m.deduplication_id
    elif m.delay_seconds is not None:
        e["DelaySeconds"] = m.delay_seconds
    return e


def send_messages(
    client: Any, queue_url: str, messages: list[OutgoingMessage], *,
    max_attempts: int = 3, max_batch_bytes: int = SQS_DEFAULT_MAX_BATCH_BYTES, sleep: Callable[[float], None] = time.sleep,
) -> SendResult:
    """まとめて送る。SenderFault（入力の誤り）は再送せず failed に、サーバー側の失敗は max_attempts 回まで再送する。"""
    fifo = queue_url.endswith(".fifo")
    result = SendResult()
    for chunk in chunk_sqs_batch(messages, max_batch_bytes):
        pending = {str(i): m for i, m in enumerate(chunk)}
        attempt = 1
        while pending:
            if attempt > 1:
                sleep(min(0.1 * 2**attempt, 3.0))
            res = client.send_message_batch(QueueUrl=queue_url, Entries=[_entry(m, i, fifo) for i, m in pending.items()])
            result.sent += len(res.get("Successful", []))
            retry: dict[str, OutgoingMessage] = {}
            for f in res.get("Failed", []):
                m = pending.get(f["Id"])
                if m is None:
                    continue
                if not f.get("SenderFault") and attempt < max_attempts:
                    retry[f["Id"]] = m
                else:
                    result.failed.append((m, str(f.get("Code"))))
            pending = retry
            attempt += 1
    return result


class _Heartbeat:
    """処理中のメッセージの可視性タイムアウトを interval 秒ごとに延ばすスレッド。"""

    def __init__(self, client: Any, queue_url: str, receipt: str, timeout: int, interval: float) -> None:
        self._done = threading.Event()
        self._args = (client, queue_url, receipt, timeout, interval)
        self._thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        client, queue_url, receipt, timeout, interval = self._args
        while not self._done.wait(interval):
            try:
                client.change_message_visibility(QueueUrl=queue_url, ReceiptHandle=receipt, VisibilityTimeout=timeout)
            except Exception:  # noqa: BLE001 - 延長の失敗で処理は止めない（再配信されるだけ）
                logger.warning("可視性タイムアウトの延長に失敗しました", exc_info=True)

    def __enter__(self) -> "_Heartbeat":
        self._thread.start()
        return self

    def __exit__(self, *exc: object) -> None:
        self._done.set()
        self._thread.join()


def run_consumer(
    client: Any, queue_url: str, handler: Callable[[Mapping[str, Any]], None], stop: threading.Event, *,
    max_messages: int = 10, wait_time_seconds: int = 20, visibility_timeout: int = 30, heartbeat_interval: Optional[float] = None,
    on_error: Optional[Callable[[BaseException, Optional[Mapping[str, Any]]], None]] = None,
) -> None:
    """stop がセットされるまで受信・処理・削除を繰り返す。1 回の受信分は順に処理する（FIFO の順序も保たれる）。

    FIFO は失敗したメッセージと同じグループの後続を処理せず残す（順序を崩さないため）。
    """
    fifo = queue_url.endswith(".fifo")
    interval = heartbeat_interval if heartbeat_interval is not None else visibility_timeout / 2
    report = on_error or (lambda e, m: logger.error("SQS の処理に失敗しました: %s", e))
    while not stop.is_set():
        try:
            res = client.receive_message(
                QueueUrl=queue_url, MaxNumberOfMessages=max_messages, WaitTimeSeconds=wait_time_seconds, VisibilityTimeout=visibility_timeout,
                MessageSystemAttributeNames=["ApproximateReceiveCount", "MessageGroupId"], MessageAttributeNames=["All"],
            )
        except Exception as e:  # noqa: BLE001 - botocore の再試行を使い切った後。少し待って続ける
            report(e, None)
            stop.wait(1.0)
            continue
        done: list[Mapping[str, Any]] = []
        failed_groups: set[str] = set()
        for m in res.get("Messages", []):
            group = m.get("Attributes", {}).get("MessageGroupId", "")
            if fifo and group in failed_groups:
                continue
            try:
                with _Heartbeat(client, queue_url, m["ReceiptHandle"], visibility_timeout, interval):
                    handler(m)
                done.append(m)
            except Exception as e:  # noqa: BLE001 - 1 件の失敗で他を止めない
                report(e, m)
                failed_groups.add(group)
        if done:
            out = client.delete_message_batch(QueueUrl=queue_url, Entries=[{"Id": str(i), "ReceiptHandle": m["ReceiptHandle"]} for i, m in enumerate(done)])
            for f in out.get("Failed", []):  # 消せなかった分は再配信される（冪等なハンドラーなら害はない）
                report(RuntimeError(f"delete_message_batch に失敗: {f.get('Code')}"), done[int(f["Id"])])
