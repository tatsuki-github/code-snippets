import json
from types import SimpleNamespace
from unittest import mock

import pytest
from azure.servicebus import ServiceBusMessageBatch, ServiceBusReceiveMode
from azure.servicebus.exceptions import MessageLockLostError

from azure_service_bus import (
    OutgoingMessage,
    PermanentMessageError,
    body_json,
    drain_queue,
    process_messages,
    send_in_batches,
    to_service_bus_message,
)


class FakeSender:
    """create_message_batch は本物の ServiceBusMessageBatch（サイズ計算も本物）を返す。"""

    def __init__(self, max_size: int) -> None:
        self.max_size = max_size
        self.sent: list[list] = []

    def create_message_batch(self, max_size_in_bytes=None):
        return ServiceBusMessageBatch(max_size_in_bytes=max_size_in_bytes or self.max_size)

    def send_messages(self, batch):
        self.sent.append([m.message_id for m in batch._messages])


def test_to_message_sets_ids_and_json_content_type():
    m = to_service_bus_message(OutgoingMessage({"orderId": 1, "名前": "テスト"}, message_id="order-1", session_id="cust-9"))
    assert m.message_id == "order-1" and m.session_id == "cust-9" and m.content_type == "application/json"
    assert json.loads(str(m)) == {"orderId": 1, "名前": "テスト"}
    assert to_service_bus_message(OutgoingMessage("x")).message_id  # UUID が入る


def test_send_splits_batches_by_size():
    sender = FakeSender(max_size=600)
    msgs = [OutgoingMessage("x" * 150, message_id=f"m{i}") for i in range(7)]
    assert send_in_batches(sender, msgs) == 7  # type: ignore[arg-type]
    assert len(sender.sent) >= 2
    assert [i for b in sender.sent for i in b] == [f"m{i}" for i in range(7)]


def test_send_rejects_single_oversized_message():
    sender = FakeSender(max_size=300)
    with pytest.raises(ValueError, match="big"):
        send_in_batches(sender, [OutgoingMessage("y" * 10, message_id="ok"), OutgoingMessage("z" * 1000, message_id="big")])  # type: ignore[arg-type]
    with pytest.raises(ValueError):
        send_in_batches(FakeSender(max_size=300), [OutgoingMessage("z" * 1000)])  # type: ignore[arg-type]


def msg(body: bytes, mid: str):
    return SimpleNamespace(body=iter([body]), message_id=mid, delivery_count=1)


class FakeReceiver:
    def __init__(self, batches):
        self.batches = list(batches)
        self.actions: list = []
        self.waits: list = []

    def receive_messages(self, max_message_count, max_wait_time):
        self.waits.append((max_message_count, max_wait_time))
        return self.batches.pop(0) if self.batches else []

    def complete_message(self, m):
        if m.message_id == "slow":
            raise MessageLockLostError(message="lock lost")
        self.actions.append(("complete", m.message_id))

    def abandon_message(self, m):
        self.actions.append(("abandon", m.message_id))

    def dead_letter_message(self, m, reason=None, error_description=None):
        self.actions.append(("dead_letter", m.message_id, reason))


def test_process_completes_abandons_dead_letters():
    receiver = FakeReceiver([
        [msg(b'{"ok": true}', "a"), msg(b"not json", "b"), msg(b'{"boom": 1}', "c")],
        [msg(b'{"ok": 1}', "slow")],
    ])

    def handler(m):
        data = body_json(m)
        if "boom" in data:
            raise RuntimeError("一時的な失敗")

    stats = process_messages(receiver, handler, max_message_count=5, max_wait_time=2)  # type: ignore[arg-type]
    assert receiver.actions == [("complete", "a"), ("dead_letter", "b", "PermanentFailure"), ("abandon", "c")]
    assert (stats.completed, stats.dead_lettered, stats.abandoned, stats.lock_lost) == (1, 1, 1, 1)
    assert receiver.waits[0] == (5, 2) and len(receiver.waits) == 3  # 空のバッチで終わる


def test_process_respects_stop_and_max_batches():
    receiver = FakeReceiver([[msg(b"{}", "a")], [msg(b"{}", "b")]])
    stats = process_messages(receiver, lambda m: None, max_batches=1)  # type: ignore[arg-type]
    assert stats.completed == 1
    assert process_messages(receiver, lambda m: None, should_stop=lambda: True).completed == 0  # type: ignore[arg-type]


def test_permanent_error_is_raised_by_body_json():
    with pytest.raises(PermanentMessageError):
        body_json(msg(b"\xff", "x"))  # type: ignore[arg-type]


def test_drain_queue_uses_peek_lock_and_closes_receiver():
    receiver = FakeReceiver([[msg(b"{}", "a")]])
    cm = mock.MagicMock()
    cm.__enter__.return_value = receiver
    client = mock.Mock()
    client.get_queue_receiver.return_value = cm
    stats = drain_queue(client, "orders", lambda m: None, max_wait_time=1, session_id="s1")
    _, kwargs = client.get_queue_receiver.call_args
    assert kwargs == {"receive_mode": ServiceBusReceiveMode.PEEK_LOCK, "max_wait_time": 1, "session_id": "s1"}
    cm.__exit__.assert_called_once()
    assert stats.completed == 1
