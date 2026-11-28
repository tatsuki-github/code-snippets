"""Azure Service Bus キューの送受信（azure-servicebus + マネージド ID / DefaultAzureCredential）。

送信: ``create_message_batch`` に詰め、サイズ上限（Standard 256 KB / Premium 1 MB 以上）に達したら送って次のバッチへ。
      ``message_id`` は重複検出（キューの設定）に使われるので、業務上の一意キー（注文 ID など）を入れる。
      セッション有効キューでは ``session_id`` が必須（同じセッションは順序どおり 1 受信者に届く）。
受信: PEEK_LOCK で受け取り、成功 → complete、恒久的な失敗（PermanentMessageError）→ dead_letter_message、
      それ以外の例外 → abandon_message（すぐ再配信。MaxDeliveryCount を超えると Service Bus が自動でデッドレターへ）。
      ``max_wait_time`` 秒メッセージが来なければ終わる。``with`` で受信者・送信者・クライアントを必ず閉じる。

再試行（retry_total など）は ServiceBusClient の既定に任せ、ここでは重ねない。
必要なロール: 送信「Azure Service Bus データ送信者」、受信「Azure Service Bus データ受信者」。
"""
from __future__ import annotations

import json
import logging
import uuid
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any, Optional, Union

from azure.core.credentials import TokenCredential
from azure.servicebus import (
    ServiceBusClient,
    ServiceBusMessage,
    ServiceBusReceivedMessage,
    ServiceBusReceiveMode,
    ServiceBusReceiver,
    ServiceBusSender,
)
from azure.servicebus.exceptions import MessageLockLostError, MessageSizeExceededError

log = logging.getLogger(__name__)

Body = Union[str, bytes, Mapping[str, Any], list[Any]]


class PermanentMessageError(Exception):
    """再試行しても成功しないメッセージ（形式不正など）。デッドレターへ送る。"""


@dataclass
class OutgoingMessage:
    body: Body
    message_id: Optional[str] = None  # 省略時は UUID（重複検出を効かせるなら業務キーを入れる）
    session_id: Optional[str] = None
    subject: Optional[str] = None
    correlation_id: Optional[str] = None
    application_properties: dict[str, Union[str, int, float, bool]] = field(default_factory=dict)
    time_to_live: Optional[timedelta] = None


@dataclass
class ProcessStats:
    completed: int = 0
    abandoned: int = 0
    dead_lettered: int = 0
    lock_lost: int = 0


def create_service_bus_client(namespace: str, credential: TokenCredential, **kwargs: Any) -> ServiceBusClient:
    """名前空間名（my-ns）か FQDN（my-ns.servicebus.windows.net）で接続する。"""
    fqdn = namespace if "." in namespace else f"{namespace}.servicebus.windows.net"
    return ServiceBusClient(fully_qualified_namespace=fqdn, credential=credential, **kwargs)


def to_service_bus_message(m: OutgoingMessage) -> ServiceBusMessage:
    if isinstance(m.body, (str, bytes)):
        body, content_type = m.body, ("text/plain" if isinstance(m.body, str) else "application/octet-stream")
    else:
        body, content_type = json.dumps(m.body, ensure_ascii=False), "application/json"
    return ServiceBusMessage(
        body,
        message_id=m.message_id or str(uuid.uuid4()),
        session_id=m.session_id,
        subject=m.subject,
        correlation_id=m.correlation_id,
        content_type=content_type,
        application_properties=dict(m.application_properties) or None,  # type: ignore[arg-type]
        time_to_live=m.time_to_live,
    )


def send_in_batches(
    sender: ServiceBusSender, messages: Iterable[OutgoingMessage], max_size_in_bytes: Optional[int] = None
) -> int:
    """サイズ上限で分割して送る。送った件数を返す。1 件で上限を超えるものは ValueError。"""
    sent = 0
    batch = sender.create_message_batch(max_size_in_bytes=max_size_in_bytes)
    for m in messages:
        sbm = to_service_bus_message(m)
        try:
            batch.add_message(sbm)
            continue
        except MessageSizeExceededError:
            if len(batch) == 0:
                raise ValueError(f"メッセージ 1 件がバッチの上限を超えています: message_id={sbm.message_id}") from None
        sender.send_messages(batch)
        sent += len(batch)
        batch = sender.create_message_batch(max_size_in_bytes=max_size_in_bytes)
        try:
            batch.add_message(sbm)
        except MessageSizeExceededError:
            raise ValueError(f"メッセージ 1 件がバッチの上限を超えています: message_id={sbm.message_id}") from None
    if len(batch) > 0:
        sender.send_messages(batch)
        sent += len(batch)
    return sent


def send_to_queue(client: ServiceBusClient, queue_name: str, messages: Iterable[OutgoingMessage]) -> int:
    with client.get_queue_sender(queue_name) as sender:  # with を抜けると AMQP リンクを閉じる
        return send_in_batches(sender, messages)


def body_bytes(message: ServiceBusReceivedMessage) -> bytes:
    """受信メッセージの本文をバイト列で返す（本文はバイト列の連なりとして届くことがある）。"""
    body: Any = message.body
    if isinstance(body, (bytes, bytearray)):
        return bytes(body)
    if isinstance(body, str):
        return body.encode("utf-8")
    return b"".join(bytes(part) for part in body)


def body_json(message: ServiceBusReceivedMessage) -> Any:
    """JSON として読む。壊れていれば PermanentMessageError（再試行しても直らない）。"""
    try:
        return json.loads(body_bytes(message))
    except (ValueError, UnicodeDecodeError) as e:
        raise PermanentMessageError(f"JSON として読めません: {e}") from e


def process_messages(
    receiver: ServiceBusReceiver,
    handler: Callable[[ServiceBusReceivedMessage], None],
    *,
    max_message_count: int = 10,
    max_wait_time: float = 5.0,
    max_batches: Optional[int] = None,
    should_stop: Callable[[], bool] = lambda: False,
) -> ProcessStats:
    """受信して 1 件ずつ handler を呼ぶ。max_wait_time 秒何も来なければ戻る。

    ロック期間（既定 30 秒〜最大 5 分）より長く処理するなら AutoLockRenewer を受信者に付ける。
    """
    stats = ProcessStats()
    batches = 0
    while not should_stop() and (max_batches is None or batches < max_batches):
        received = receiver.receive_messages(max_message_count=max_message_count, max_wait_time=max_wait_time)
        batches += 1
        if not received:
            break
        for msg in received:
            try:
                handler(msg)
                receiver.complete_message(msg)
                stats.completed += 1
            except MessageLockLostError:
                # complete が間に合わなかった。再配信されるので handler は冪等に作る。
                log.warning("ロックを失いました（再配信されます）: message_id=%s", msg.message_id)
                stats.lock_lost += 1
            except PermanentMessageError as e:
                receiver.dead_letter_message(msg, reason="PermanentFailure", error_description=str(e)[:1024])
                stats.dead_lettered += 1
            except Exception:  # noqa: BLE001 — 想定外は再試行に回す
                log.exception("処理に失敗しました（再試行します）: message_id=%s delivery_count=%s",
                              msg.message_id, msg.delivery_count)
                receiver.abandon_message(msg)
                stats.abandoned += 1
    return stats


def drain_queue(
    client: ServiceBusClient,
    queue_name: str,
    handler: Callable[[ServiceBusReceivedMessage], None],
    *,
    max_wait_time: float = 5.0,
    session_id: Optional[str] = None,
) -> ProcessStats:
    """キューが空になるまで処理して閉じる（バッチジョブ向け）。セッション有効キューは session_id を渡す。"""
    kwargs: dict[str, Any] = {"receive_mode": ServiceBusReceiveMode.PEEK_LOCK, "max_wait_time": max_wait_time}
    if session_id is not None:
        kwargs["session_id"] = session_id
    with client.get_queue_receiver(queue_name, **kwargs) as receiver:
        return process_messages(receiver, handler, max_wait_time=max_wait_time)
