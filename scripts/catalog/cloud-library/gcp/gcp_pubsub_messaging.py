"""Cloud Pub/Sub の公開と受信（公式 SDK google-cloud-pubsub・ADC）。鍵ファイルは使わない。

認証は ADC: Cloud Run / GKE ではアタッチしたサービスアカウント（公開は roles/pubsub.publisher、
受信は roles/pubsub.subscriber）、ローカルでは ``gcloud auth application-default login``。
プロジェクト ID・トピック名・サブスクリプション名は引数か環境変数で渡す。

提供: PublisherClient の batch_settings / publisher_options（enable_message_ordering）、JSON の公開と
future.result による完了待ち、順序指定キーの失敗時の resume_publish、
SubscriberClient.subscribe と FlowControl、成功で ack / 失敗で nack、streaming_pull_future のキャンセルによる正常停止。
公開の再試行は SDK 既定に任せ、ここでは二重に再試行しない。
"""
from __future__ import annotations

import json
import logging
import threading
from concurrent import futures
from typing import Any, Callable, Optional

from google.cloud.pubsub_v1 import PublisherClient, SubscriberClient, types
from google.cloud.pubsub_v1.subscriber.futures import StreamingPullFuture
from google.cloud.pubsub_v1.subscriber.message import Message

logger = logging.getLogger(__name__)

#: Pub/Sub の制限（メッセージ 10 MB・属性 100 個・キー 256 バイト・値 1024 バイト）。
MAX_MESSAGE_BYTES = 10_000_000
MAX_ATTRIBUTES = 100


class PubSubPublishError(Exception):
    """公開に失敗した。ordering_key 付きなら resume_publish 済み。"""

    def __init__(self, message: str, ordering_key: str = "") -> None:
        super().__init__(message)
        self.ordering_key = ordering_key


class PoisonMessageError(Exception):
    """再配信しても直らないメッセージ（形が不正など）。ack して捨てる。"""


def make_publisher(
    *,
    max_messages: int = 100,
    max_bytes: int = 1_000_000,
    max_latency: float = 0.01,
    enable_message_ordering: bool = False,
    api_endpoint: Optional[str] = None,
) -> PublisherClient:
    """バッチ設定付きの PublisherClient を作る（1 プロセスで 1 つを使い回す）。

    順序指定キーを使うなら enable_message_ordering=True にし、api_endpoint をリージョンのエンドポイント
    （例 "asia-northeast1-pubsub.googleapis.com:443"）に揃えると順序が保たれやすい。
    """
    kwargs: dict[str, Any] = {
        "batch_settings": types.BatchSettings(max_messages=max_messages, max_bytes=max_bytes, max_latency=max_latency),
        "publisher_options": types.PublisherOptions(enable_message_ordering=enable_message_ordering),
    }
    if api_endpoint:
        kwargs["client_options"] = {"api_endpoint": api_endpoint}
    return PublisherClient(**kwargs)


def _check_attributes(attributes: dict[str, str]) -> None:
    if len(attributes) > MAX_ATTRIBUTES:
        raise ValueError(f"属性は {MAX_ATTRIBUTES} 個までです")
    for k, v in attributes.items():
        if not isinstance(v, str):
            raise TypeError(f"属性 {k} の値は文字列にしてください")
        if not k or len(k.encode()) > 256 or k.startswith("goog"):
            raise ValueError(f"属性キーが不正です（空・256 バイト超・goog で始まる）: {k}")
        if len(v.encode()) > 1024:
            raise ValueError(f"属性 {k} の値が 1024 バイトを超えています")


class JsonPublisher:
    """JSON を 1 つのトピックへ公開する。"""

    def __init__(self, publisher: PublisherClient, topic_path: str) -> None:
        self._publisher = publisher
        self.topic_path = topic_path

    def publish_async(self, payload: Any, *, ordering_key: str = "", attributes: Optional[dict[str, str]] = None) -> futures.Future:
        """公開して Future を返す（まとめて送るときは先に全部呼び、あとで result を待つ）。"""
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(data) > MAX_MESSAGE_BYTES:
            raise ValueError(f"メッセージが {MAX_MESSAGE_BYTES} バイトを超えています。本体は Cloud Storage に置き、パスを送ってください")
        attrs = {"content-type": "application/json", **(attributes or {})}
        _check_attributes(attrs)
        return self._publisher.publish(self.topic_path, data, ordering_key=ordering_key, **attrs)

    def _wait(self, future: futures.Future, ordering_key: str, timeout: float) -> str:
        try:
            return str(future.result(timeout=timeout))
        except Exception as e:  # noqa: BLE001 - SDK の例外を包み直す
            if ordering_key:
                # 順序指定キーの公開が失敗すると、SDK はそのキーを止める。再開してから知らせる。
                self._publisher.resume_publish(self.topic_path, ordering_key)
            raise PubSubPublishError(f"{self.topic_path} への公開に失敗しました: {e}", ordering_key) from e

    def publish(self, payload: Any, *, ordering_key: str = "", attributes: Optional[dict[str, str]] = None, timeout: float = 60.0) -> str:
        """公開してメッセージ ID を返す（完了まで待つ）。"""
        return self._wait(self.publish_async(payload, ordering_key=ordering_key, attributes=attributes), ordering_key, timeout)

    def publish_many(self, payloads: list[Any], *, ordering_key: str = "", timeout: float = 60.0) -> list[str]:
        """まとめて公開する（バッチが効く）。1 件でも失敗したら PubSubPublishError。"""
        pending = [self.publish_async(p, ordering_key=ordering_key) for p in payloads]
        return [self._wait(f, ordering_key, timeout) for f in pending]

    def close(self) -> None:
        """未送信のバッチを送り切ってから止める（終了前に必ず呼ぶ）。"""
        self._publisher.stop()


def decode_json(message: Message) -> Any:
    """メッセージの本文を JSON として解析する。解析できなければ PoisonMessageError。"""
    try:
        return json.loads(bytes(message.data).decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise PoisonMessageError(f"メッセージ {message.message_id} は JSON ではありません") from e


def subscribe(
    subscriber: SubscriberClient,
    subscription_path: str,
    handler: Callable[[Message], None],
    *,
    max_messages: int = 10,
    max_bytes: int = 50 * 1024 * 1024,
    on_handler_error: Optional[Callable[[BaseException, Message], None]] = None,
) -> StreamingPullFuture:
    """受信を始めて StreamingPullFuture を返す。

    handler が正常に戻れば ack、例外なら nack（サブスクリプションの再試行ポリシーとデッドレターに任せる）、
    PoisonMessageError なら ack して捨てる。FlowControl の max_messages が並列に処理する件数の上限になる。
    少なくとも 1 回配信なので、handler は同じメッセージを二度処理しても安全にする。
    """

    def callback(message: Message) -> None:
        try:
            handler(message)
        except PoisonMessageError as e:
            logger.warning("捨てたメッセージ %s: %s", message.message_id, e)
            if on_handler_error:
                on_handler_error(e, message)
            message.ack()
        except Exception as e:  # noqa: BLE001 - どの例外でも nack して再配信させる
            logger.warning("処理に失敗したメッセージ %s: %s", message.message_id, type(e).__name__)
            if on_handler_error:
                on_handler_error(e, message)
            message.nack()
        else:
            message.ack()

    flow = types.FlowControl(max_messages=max_messages, max_bytes=max_bytes)
    # await_callbacks_on_shutdown=True で、cancel 後の result() が処理中のコールバックの終了を待つ。
    return subscriber.subscribe(subscription_path, callback=callback, flow_control=flow, await_callbacks_on_shutdown=True)


def run_until_stopped(streaming_pull_future: StreamingPullFuture, stop: threading.Event, *, poll_seconds: float = 1.0) -> None:
    """stop が立つまで受信を続け、立ったら cancel して処理中のものを待ってから戻る。

    ストリームが回復できないエラー（権限なし・サブスクリプションなし等）で止まったら、その例外をそのまま投げる。
    """
    while not stop.is_set():
        try:
            streaming_pull_future.result(timeout=poll_seconds)
            return  # 外から cancel された
        except futures.TimeoutError:
            continue
    streaming_pull_future.cancel()
    try:
        streaming_pull_future.result()  # シャットダウンの完了を待つ
    except futures.CancelledError:
        pass
