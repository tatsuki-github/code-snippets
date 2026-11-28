import json
import logging
import typing
from typing import Any
from datetime import datetime, timezone

import azure.functions as func
import pytest
from azure.functions.blob import InputStream
from azure.functions.queue import QueueMessage as WorkerQueueMessage
from azure.functions.queue import QueueMessageOutConverter
from azure.functions.servicebus import ServiceBusMessage as WorkerServiceBusMessage

from azure_function_triggers import (
    POISON_QUEUE,
    bp,
    enqueue_daily_work,
    on_order_changed,
    on_order_message,
    on_upload,
    plan_work_items,
    process_work_item,
)


class FakeOut:
    def __init__(self):
        self.value: Any = None

    def set(self, val):
        self.value = val

    def get(self):
        return self.value


def bindings():
    app = func.FunctionApp()
    app.register_functions(bp)
    return {f.get_function_name(): json.loads(f.get_function_json())["bindings"] for f in app.get_functions()}


def test_bindings_use_identity_connection_names_and_v4_cosmos_args():
    b = bindings()
    cosmos = b["OnOrderChanged"][0]
    assert cosmos["type"] == "cosmosDBTrigger" and cosmos["connection"] == "CosmosDbConnection"
    assert cosmos["containerName"] == "orders" and cosmos["leaseContainerName"] == "leases"
    assert cosmos["createLeaseContainerIfNotExists"] is False
    assert b["OnUpload"][0]["source"] == "EventGrid"
    assert b["OnOrderMessage"][0]["connection"] == "ServiceBusConnection"
    outs = {x["name"]: x for x in b["ProcessWorkItem"] if x["direction"] == "OUT"}
    assert outs["poison"]["queueName"] == POISON_QUEUE
    timer = next(x for x in b["EnqueueDailyWork"] if x["type"] == "timerTrigger")
    assert timer["useMonitor"] is True and timer["runOnStartup"] is False


def test_queue_output_annotation_passes_worker_check():
    app = func.FunctionApp()
    app.register_functions(bp)
    fn = next(f for f in app.get_functions() if f.get_function_name() == "EnqueueDailyWork")
    hints = typing.get_type_hints(fn.get_user_function())
    inner = typing.get_args(hints["out"])[0]
    assert QueueMessageOutConverter.check_output_type_annotation(inner)


def test_timer_enqueues_one_message_per_tenant_and_logs_past_due(caplog):
    out = FakeOut()
    with caplog.at_level(logging.WARNING):
        enqueue_daily_work(timer=func.TimerRequest(past_due=True), out=out)
    assert "past_due" in caplog.text
    assert [json.loads(m)["tenant"] for m in out.get()] == ["tenant-a", "tenant-b"]


def test_plan_ids_are_stable_per_day():
    now = datetime(2026, 11, 28, 18, tzinfo=timezone.utc)
    assert plan_work_items(now, ["t"]) == plan_work_items(now, ["t"])
    assert json.loads(plan_work_items(now, ["t"])[0])["id"] == "t:2026-11-28"


def qmsg(body: str, dequeue_count=1):
    return WorkerQueueMessage(id="m1", body=body.encode(), dequeue_count=dequeue_count)


def test_queue_success_and_permanent_failure_goes_to_poison():
    poison = FakeOut()
    process_work_item(msg=qmsg('{"id": "a", "tenant": "t"}'), poison=poison)
    assert poison.get() is None
    process_work_item(msg=qmsg("not json"), poison=poison)
    assert json.loads(poison.get())["messageId"] == "m1"


def test_queue_transient_failure_is_raised_and_logged_on_last_attempt(monkeypatch, caplog):
    import azure_function_triggers as t

    def boom(body):
        raise RuntimeError("一時的")

    monkeypatch.setattr(t, "handle_work_item", boom)
    with caplog.at_level(logging.ERROR), pytest.raises(RuntimeError):
        process_work_item(msg=qmsg("{}", dequeue_count=5), poison=FakeOut())
    assert "最後の試行" in caplog.text


def test_blob_skips_large_and_reads_small(caplog):
    with caplog.at_level(logging.INFO):
        on_upload(blob=InputStream(data=b"hello", name="uploads/a.txt", length=5))
        on_upload(blob=InputStream(data=b"", name="uploads/big.bin", length=10**9))
    assert "bytes=5" in caplog.text and "大きすぎる" in caplog.text


def sbmsg(body, message_id, delivery_count):
    return WorkerServiceBusMessage(
        body=body, message_id=message_id, delivery_count=delivery_count, application_properties={}, user_properties={}
    )


def test_service_bus_invalid_json_is_dropped_not_retried(caplog):
    with caplog.at_level(logging.INFO):
        on_order_message(msg=sbmsg(b"{bad", "x", 1))
        on_order_message(msg=sbmsg(b'{"id": 1}', "y", 2))
    assert "破棄" in caplog.text and "delivery_count=2" in caplog.text


def test_cosmos_change_feed_iterates_documents(caplog):
    docs = func.DocumentList([func.Document.from_dict({"id": "o1", "status": "paid"})])
    with caplog.at_level(logging.INFO):
        on_order_changed(docs=docs)
    assert "id=o1 status=paid" in caplog.text
