"""gcp_pubsub_messaging のテスト（ネットワークなし。クライアントは unittest.mock と偽物）。"""
from __future__ import annotations

import json
import threading
from concurrent import futures
from typing import Any
from unittest import mock

import pytest
from google.api_core import exceptions as gexc
from google.cloud.pubsub_v1 import types

import gcp_pubsub_messaging as m
from gcp_pubsub_messaging import JsonPublisher, PoisonMessageError, PubSubPublishError, decode_json, make_publisher, run_until_stopped, subscribe

TOPIC = "projects/p/topics/t"


def done_future(value: Any = None, exc: BaseException | None = None) -> futures.Future:
    f: futures.Future = futures.Future()
    if exc is not None:
        f.set_exception(exc)
    else:
        f.set_result(value)
    return f


class FakeMessage:
    def __init__(self, data: bytes, message_id: str = "1") -> None:
        self.data, self.message_id, self.attributes = data, message_id, {}
        self.acked = self.nacked = 0

    def ack(self) -> None:
        self.acked += 1

    def nack(self) -> None:
        self.nacked += 1


def test_make_publisher_passes_batch_and_ordering() -> None:
    with mock.patch.object(m, "PublisherClient") as cls:
        make_publisher(max_messages=50, max_latency=0.05, enable_message_ordering=True, api_endpoint="asia-northeast1-pubsub.googleapis.com:443")
    kw = cls.call_args.kwargs
    assert kw["batch_settings"] == types.BatchSettings(max_messages=50, max_bytes=1_000_000, max_latency=0.05)
    assert kw["publisher_options"].enable_message_ordering is True
    assert kw["client_options"] == {"api_endpoint": "asia-northeast1-pubsub.googleapis.com:443"}


def test_publish_json_with_attributes() -> None:
    pub = mock.Mock()
    pub.publish.return_value = done_future("m-1")
    p = JsonPublisher(pub, TOPIC)
    assert p.publish({"a": "日本"}, attributes={"eventType": "x"}) == "m-1"
    args, kwargs = pub.publish.call_args
    assert args[0] == TOPIC and json.loads(args[1].decode()) == {"a": "日本"}
    assert kwargs == {"ordering_key": "", "content-type": "application/json", "eventType": "x"}
    p.close()
    pub.stop.assert_called_once()


def test_publish_failure_with_ordering_key_resumes() -> None:
    pub = mock.Mock()
    pub.publish.return_value = done_future(exc=gexc.DeadlineExceeded("timeout"))
    p = JsonPublisher(pub, TOPIC)
    with pytest.raises(PubSubPublishError) as ei:
        p.publish({"n": 1}, ordering_key="k1")
    assert ei.value.ordering_key == "k1"
    pub.resume_publish.assert_called_once_with(TOPIC, "k1")
    pub.resume_publish.reset_mock()
    with pytest.raises(PubSubPublishError):
        p.publish({"n": 2})
    pub.resume_publish.assert_not_called()


def test_publish_many_waits_after_sending_all() -> None:
    order: list[str] = []

    class RecordingFuture(futures.Future):
        def result(self, timeout: float | None = None) -> Any:
            order.append("wait")
            return super().result(timeout)

    def publish(topic: str, data: bytes, **kw: Any) -> futures.Future:
        order.append("publish")
        f = RecordingFuture()
        f.set_result(f"id{json.loads(data)['i']}")
        return f

    pub = mock.Mock()
    pub.publish.side_effect = publish
    assert JsonPublisher(pub, TOPIC).publish_many([{"i": 0}, {"i": 1}, {"i": 2}]) == ["id0", "id1", "id2"]
    assert order == ["publish"] * 3 + ["wait"] * 3  # 全部送ってから待つのでバッチが効く


def test_publish_validates_limits() -> None:
    p = JsonPublisher(mock.Mock(), TOPIC)
    with pytest.raises(ValueError):
        p.publish({}, attributes={"googx": "v"})
    with pytest.raises(ValueError):
        p.publish({}, attributes={"k": "x" * 1025})
    with pytest.raises(ValueError):
        p.publish({}, attributes={f"k{i}": "v" for i in range(100)})
    with pytest.raises(ValueError, match="Cloud Storage"):
        p.publish("x" * m.MAX_MESSAGE_BYTES)


def test_subscribe_acks_nacks_and_drops_poison() -> None:
    sub = mock.Mock()
    errors: list[str] = []

    def handler(msg: Any) -> None:
        body = decode_json(msg)
        if not body.get("ok"):
            raise RuntimeError("一時的な失敗")

    subscribe(sub, "projects/p/subscriptions/s", handler, max_messages=5, on_handler_error=lambda e, msg: errors.append(f"{msg.message_id}:{type(e).__name__}"))
    kw = sub.subscribe.call_args.kwargs
    assert kw["flow_control"].max_messages == 5 and kw["await_callbacks_on_shutdown"] is True
    callback = kw["callback"]
    ok, ng, bad = FakeMessage(b'{"ok":true}', "1"), FakeMessage(b'{"ok":false}', "2"), FakeMessage(b"\xff", "3")
    for msg in (ok, ng, bad):
        callback(msg)
    assert (ok.acked, ok.nacked, ng.acked, ng.nacked, bad.acked, bad.nacked) == (1, 0, 0, 1, 1, 0)
    assert errors == ["2:RuntimeError", "3:PoisonMessageError"]


def test_decode_json() -> None:
    assert decode_json(FakeMessage(b"[1]")) == [1]
    with pytest.raises(PoisonMessageError):
        decode_json(FakeMessage(b"{"))


class FakeStreamingPullFuture:
    """StreamingPullFuture と同じく、cancel で停止を始め、result で完了を待つ。"""

    def __init__(self) -> None:
        self._f: futures.Future = futures.Future()
        self.cancel_calls = 0

    def result(self, timeout: float | None = None) -> Any:
        return self._f.result(timeout=timeout)

    def cancel(self) -> bool:
        self.cancel_calls += 1
        if not self._f.done():
            self._f.set_result(True)
        return True

    def fail(self, e: BaseException) -> None:
        self._f.set_exception(e)


def test_run_until_stopped_cancels_on_stop() -> None:
    f, stop = FakeStreamingPullFuture(), threading.Event()
    threading.Timer(0.05, stop.set).start()
    run_until_stopped(f, stop, poll_seconds=0.01)
    assert f.cancel_calls == 1


def test_run_until_stopped_raises_fatal_stream_error() -> None:
    f, stop = FakeStreamingPullFuture(), threading.Event()
    f.fail(gexc.PermissionDenied("denied"))
    with pytest.raises(gexc.PermissionDenied):
        run_until_stopped(f, stop, poll_seconds=0.01)
