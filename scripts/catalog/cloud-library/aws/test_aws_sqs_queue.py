"""aws_sqs_queue のテスト。送信と基本の受信は botocore の Stubber、可視性の延長（別スレッド）は呼び出しを記録する偽の client で確かめる。"""
from __future__ import annotations

import threading
import time
from typing import Any

import boto3
import pytest
from botocore.stub import ANY, Stubber

from aws_sqs_queue import OutgoingMessage, chunk_sqs_batch, run_consumer, send_messages, sqs_message_size

STD = "https://sqs.ap-northeast-1.amazonaws.com/123456789012/jobs"
FIFO = STD + ".fifo"


@pytest.fixture()
def client():
    # テスト用のダミー資格情報（Stubber が応答するので送信はされない）
    return boto3.client("sqs", region_name="ap-northeast-1", aws_access_key_id="AKIDTESTONLY", aws_secret_access_key="test-only-secret")


def test_chunk_は10件とサイズで分ける():
    assert [len(c) for c in chunk_sqs_batch([OutgoingMessage(f"m{i}") for i in range(23)])] == [10, 10, 3]
    assert [len(c) for c in chunk_sqs_batch([OutgoingMessage("x" * 100 * 1024) for _ in range(4)])] == [2, 2]
    with pytest.raises(ValueError):
        chunk_sqs_batch([OutgoingMessage("x" * (256 * 1024 + 1))])
    assert sqs_message_size(OutgoingMessage("あ", attributes={"k": "v"})) == 3 + 1 + 6 + 1


def test_send_はサーバー側の失敗だけ再送する(client):
    msgs = [OutgoingMessage("a"), OutgoingMessage("b"), OutgoingMessage("c", attributes={"type": "x"})]
    with Stubber(client) as st:
        st.add_response(
            "send_message_batch",
            {"Successful": [{"Id": "2", "MessageId": "m2", "MD5OfMessageBody": "x"}],
             "Failed": [{"Id": "0", "SenderFault": False, "Code": "InternalError"}, {"Id": "1", "SenderFault": True, "Code": "InvalidParameterValue"}]},
            {"QueueUrl": STD, "Entries": [{"Id": "0", "MessageBody": "a"}, {"Id": "1", "MessageBody": "b"},
                                          {"Id": "2", "MessageBody": "c", "MessageAttributes": {"type": {"DataType": "String", "StringValue": "x"}}}]},
        )
        st.add_response("send_message_batch", {"Successful": [{"Id": "0", "MessageId": "m0", "MD5OfMessageBody": "x"}], "Failed": []},
                        {"QueueUrl": STD, "Entries": [{"Id": "0", "MessageBody": "a"}]})
        r = send_messages(client, STD, msgs, sleep=lambda s: None)
        st.assert_no_pending_responses()
    assert r.sent == 2
    assert [(m.body, code) for m, code in r.failed] == [("b", "InvalidParameterValue")]


def test_FIFO_は_MessageGroupId_を付け_無ければ送らない(client):
    with Stubber(client) as st:
        st.add_response("send_message_batch", {"Successful": [{"Id": "0", "MessageId": "m", "MD5OfMessageBody": "x"}], "Failed": []},
                        {"QueueUrl": FIFO, "Entries": [{"Id": "0", "MessageBody": "a", "MessageGroupId": "user-1", "MessageDeduplicationId": "evt-1"}]})
        assert send_messages(client, FIFO, [OutgoingMessage("a", group_id="user-1", deduplication_id="evt-1", delay_seconds=5)]).sent == 1
    with pytest.raises(ValueError, match="group_id"):
        send_messages(client, FIFO, [OutgoingMessage("b")])


def test_受信ループは成功分だけ削除し_stop_で止まる(client):
    stop = threading.Event()
    recv = {"QueueUrl": STD, "MaxNumberOfMessages": 10, "WaitTimeSeconds": 20, "VisibilityTimeout": 30, "MessageSystemAttributeNames": ANY, "MessageAttributeNames": ["All"]}
    with Stubber(client) as st:
        st.add_response("receive_message", {"Messages": [{"MessageId": "1", "ReceiptHandle": "r1", "Body": "ok"}, {"MessageId": "2", "ReceiptHandle": "r2", "Body": "ng"}]}, recv)
        st.add_response("delete_message_batch", {"Successful": [{"Id": "0"}], "Failed": []}, {"QueueUrl": STD, "Entries": [{"Id": "0", "ReceiptHandle": "r1"}]})
        st.add_response("receive_message", {}, recv)
        errors: list[BaseException] = []

        def handler(m: Any) -> None:
            if m["Body"] == "ng":
                raise RuntimeError("処理失敗")

        def on_error(e: BaseException, m: Any) -> None:
            errors.append(e)

        calls = {"n": 0}
        orig = client.receive_message

        def receive_then_stop(**kw: Any) -> Any:
            calls["n"] += 1
            if calls["n"] == 2:
                stop.set()
            return orig(**kw)

        client.receive_message = receive_then_stop  # type: ignore[method-assign]
        run_consumer(client, STD, handler, stop, heartbeat_interval=60, on_error=on_error)
        st.assert_no_pending_responses()
    assert len(errors) == 1


class _RecordingClient:
    """呼び出しを記録する偽の SQS client（別スレッドからの change_message_visibility を数える）。"""

    def __init__(self, batches: list[list[dict[str, Any]]], stop: threading.Event) -> None:
        self.batches, self.stop = batches, stop
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self.lock = threading.Lock()

    def _rec(self, name: str, kw: dict[str, Any]) -> None:
        with self.lock:
            self.calls.append((name, kw))

    def receive_message(self, **kw: Any) -> dict[str, Any]:
        self._rec("receive", kw)
        if not self.batches:
            self.stop.set()
            return {}
        return {"Messages": self.batches.pop(0)}

    def change_message_visibility(self, **kw: Any) -> dict[str, Any]:
        self._rec("extend", kw)
        return {}

    def delete_message_batch(self, **kw: Any) -> dict[str, Any]:
        self._rec("delete", kw)
        return {"Successful": [{"Id": e["Id"]} for e in kw["Entries"]], "Failed": []}


def test_処理中は可視性タイムアウトを延ばす():
    stop = threading.Event()
    c = _RecordingClient([[{"MessageId": "1", "ReceiptHandle": "r1", "Body": "slow"}]], stop)
    run_consumer(c, STD, lambda m: time.sleep(0.08), stop, visibility_timeout=60, heartbeat_interval=0.02)
    ext = [kw for name, kw in c.calls if name == "extend"]
    assert len(ext) >= 2
    assert all(kw["ReceiptHandle"] == "r1" and kw["VisibilityTimeout"] == 60 for kw in ext)
    names = [n for n, _ in c.calls]
    assert names.index("delete") > max(i for i, n in enumerate(names) if n == "extend")  # 延長は削除より前に止まる


def test_FIFO_は失敗したグループの後続を残す():
    stop = threading.Event()
    msg = lambda i, g: {"MessageId": i, "ReceiptHandle": f"r{i}", "Body": i, "Attributes": {"MessageGroupId": g}}  # noqa: E731
    c = _RecordingClient([[msg("1", "A"), msg("2", "B"), msg("3", "A"), msg("4", "B")]], stop)
    seen: list[str] = []

    def handler(m: Any) -> None:
        seen.append(m["Body"])
        if m["Body"] == "1":
            raise RuntimeError("x")

    run_consumer(c, FIFO, handler, stop, on_error=lambda e, m: None)
    assert seen == ["1", "2", "4"]
    deletes = [kw for n, kw in c.calls if n == "delete"]
    assert [e["ReceiptHandle"] for e in deletes[0]["Entries"]] == ["r2", "r4"]
