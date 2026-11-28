import asyncio
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any, Callable, Optional

import azure.durable_functions as df
import azure.functions as func
import pytest

from azure_durable_orchestrations import (
    RETRY,
    bp,
    fan_out_fan_in,
    order_chain,
    process_batches,
    start_orchestration,
    validate_order,
)


# ---- 偽の context と、オーケストレーターのジェネレーターを動かすドライバー ----

@dataclass
class Call:
    kind: str  # activity / activity_retry / sub
    name: str
    input: Any
    retry: Any = None
    instance_id: Optional[str] = None


@dataclass
class All:
    tasks: list


@dataclass
class FakeContext:
    input: Any
    instance_id: str = "parent-1"
    is_replaying: bool = False
    current_utc_datetime: datetime = datetime(2026, 11, 28, tzinfo=timezone.utc)
    statuses: list = field(default_factory=list)
    calls: list = field(default_factory=list)

    def get_input(self):
        return self.input

    def _rec(self, call):
        self.calls.append(call)
        return call

    def call_activity(self, name, input_=None):
        return self._rec(Call("activity", name, input_))

    def call_activity_with_retry(self, name, retry_options, input_=None):
        return self._rec(Call("activity_retry", name, input_, retry=retry_options))

    def call_sub_orchestrator(self, name, input_=None, instance_id=None):
        return self._rec(Call("sub", name, input_, instance_id=instance_id))

    def task_all(self, tasks):
        return All(list(tasks))

    def set_custom_status(self, status):
        self.statuses.append(status)


def run(gen, resolve: Callable[[Call], Any]):
    """yield されたタスクを resolve で結果に変えて送り返し、return 値を返す。"""
    value: Any = None
    yielded: list = []
    try:
        while True:
            task = gen.send(value)
            yielded.append(task)
            value = [resolve(t) for t in task.tasks] if isinstance(task, All) else resolve(task)
    except StopIteration as stop:
        return stop.value, yielded


def activity_results(call: Call):
    if call.name == "list_items":
        return [f"{call.input}-{i}" for i in range(25)]
    if call.name == "process_item":
        return {"item": call.input, "ok": not call.input.endswith("-7")}
    if call.name == "fan_out_fan_in":
        return {"batchId": call.input["batchId"], "total": 25, "failed": 0}
    return {**call.input, call.name: True}


def test_order_chain_runs_steps_in_order_with_retry():
    ctx: Any = FakeContext({"orderId": "o1", "items": [1]})
    result, _ = run(order_chain(ctx), activity_results)
    assert [(c.kind, c.name) for c in ctx.calls] == [
        ("activity", "validate_order"), ("activity_retry", "reserve_stock"), ("activity_retry", "charge_payment"),
    ]
    assert ctx.calls[1].retry is RETRY and result["charge_payment"] is True
    assert ctx.statuses[-1] == {"step": "done"}


def test_fan_out_respects_max_parallel():
    ctx: Any = FakeContext({"batchId": "b1", "maxParallel": 10})
    result, yielded = run(fan_out_fan_in(ctx), activity_results)
    sizes = [len(t.tasks) for t in yielded if isinstance(t, All)]
    assert sizes == [10, 10, 5]
    assert result == {"batchId": "b1", "total": 25, "failed": 1}
    assert ctx.statuses[-1] == {"processed": 25, "total": 25}
    assert all(c.retry is RETRY for c in ctx.calls if c.name == "process_item")


def test_sub_orchestrations_get_deterministic_ids():
    ctx: Any = FakeContext({"batchIds": ["a", "b"]}, instance_id="job-42")
    result, _ = run(process_batches(ctx), activity_results)
    assert [c.instance_id for c in ctx.calls] == ["job-42-a", "job-42-b"]
    assert result == {"batches": 2, "total": 50}


def test_activity_validation():
    with pytest.raises(ValueError):
        validate_order({"orderId": ""})


def test_all_functions_are_registered():
    app = df.DFApp()
    app.register_functions(bp)
    names = {f.get_function_name() for f in app.get_functions()}
    assert {"order_chain", "fan_out_fan_in", "process_batches", "process_item", "StartOrchestration"} <= names


# ---- HTTP スターター ----

class FakeClient:
    def __init__(self, existing=None):
        self.existing = existing
        self.started: list = []

    async def get_status(self, instance_id):
        return SimpleNamespace(runtime_status=self.existing)

    async def start_new(self, name, instance_id=None, client_input=None):
        self.started.append((name, instance_id, client_input))
        return instance_id or "generated-id"

    def create_check_status_response(self, req, instance_id):
        return func.HttpResponse(json.dumps({"id": instance_id}), status_code=202, mimetype="application/json")


def request(name, body=b"", params=None):
    return func.HttpRequest("POST", f"http://localhost/api/orchestrators/{name}", route_params={"name": name},
                            params=params or {}, headers={"Content-Type": "application/json"}, body=body)


def test_starter_starts_and_returns_202():
    client = FakeClient()
    res = asyncio.run(start_orchestration(request("order_chain", b'{"orderId": "o1"}'), client))  # type: ignore[arg-type]
    assert res.status_code == 202 and client.started == [("order_chain", None, {"orderId": "o1"})]


def test_starter_rejects_unknown_bad_json_and_running_singleton():
    assert asyncio.run(start_orchestration(request("nope"), FakeClient())).status_code == 404  # type: ignore[arg-type]
    assert asyncio.run(start_orchestration(request("order_chain", b"{bad"), FakeClient())).status_code == 400  # type: ignore[arg-type]
    running = FakeClient(existing=df.OrchestrationRuntimeStatus.Running)
    res = asyncio.run(start_orchestration(request("order_chain", params={"instanceId": "o1"}), running))  # type: ignore[arg-type]
    assert res.status_code == 409 and running.started == []
    done = FakeClient(existing=df.OrchestrationRuntimeStatus.Completed)
    res = asyncio.run(start_orchestration(request("order_chain", params={"instanceId": "o1"}), done))  # type: ignore[arg-type]
    assert res.status_code == 202 and done.started == [("order_chain", "o1", None)]
    bad_id = asyncio.run(start_orchestration(request("order_chain", params={"instanceId": "a/b"}), FakeClient()))  # type: ignore[arg-type]
    assert bad_id.status_code == 400
