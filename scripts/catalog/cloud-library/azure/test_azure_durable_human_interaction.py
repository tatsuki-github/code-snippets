import asyncio
import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any, Optional

import azure.durable_functions as df
import azure.functions as func

from azure_durable_human_interaction import (
    APPROVAL_EVENT,
    approval_workflow,
    bp,
    job_monitor,
    start_approval,
    start_monitor,
    submit_decision,
)

T0 = datetime(2026, 11, 28, 9, 0, tzinfo=timezone.utc)


# ---- 偽の context（タスクは結果と完了状態を持つ） ----

class Task:
    def __init__(self, kind: str, name: str = "", input: Any = None, fire_at: Optional[datetime] = None):
        self.kind, self.name, self.input, self.fire_at = kind, name, input, fire_at
        self.result: Any = None
        self.is_completed = False
        self.cancelled = False

    def cancel(self):
        assert not self.is_completed, "完了したタイマーは cancel できない（本物の SDK も ValueError）"
        self.cancelled = True


class AnyTask:
    def __init__(self, tasks):
        self.tasks = tasks


class FakeContext:
    def __init__(self, inp, instance_id="inst-1", now=T0):
        self.input, self.instance_id, self.current_utc_datetime = inp, instance_id, now
        self.calls: list[Task] = []
        self.timers: list[Task] = []
        self.statuses: list = []
        self.continued_with: Any = "not-called"

    def get_input(self):
        return self.input

    def call_activity(self, name, input_=None):
        t = Task("activity", name, input_)
        self.calls.append(t)
        return t

    def create_timer(self, fire_at):
        t = Task("timer", fire_at=fire_at)
        self.timers.append(t)
        return t

    def wait_for_external_event(self, name):
        return Task("event", name)

    def task_any(self, tasks):
        return AnyTask(tasks)

    def set_custom_status(self, s):
        self.statuses.append(s)

    def continue_as_new(self, inp):
        self.continued_with = inp


def run(gen, on_any, activity=lambda t: {**(t.input or {}), "ok": True} if isinstance(t.input, dict) else None):
    """task_any は on_any で勝者を決める。勝者は完了扱いにして返す。"""
    value: Any = None
    try:
        while True:
            task = gen.send(value)
            if isinstance(task, AnyTask):
                winner = on_any(task.tasks)
                winner.is_completed = True
                value = winner
            elif task.kind == "timer":
                task.is_completed = True
                value = None
            else:
                value = activity(task)
    except StopIteration as stop:
        return stop.value


REQ = {"requestId": "r1", "approver": "boss@example.com", "timeoutHours": 48}


def test_approval_wins_and_timer_is_cancelled():
    ctx: Any = FakeContext(REQ)

    def approve(tasks):
        event = next(t for t in tasks if t.kind == "event")
        assert event.name == APPROVAL_EVENT
        event.result = {"approved": True, "by": "boss@example.com"}
        return event

    result = run(approval_workflow(ctx), approve)
    assert ctx.timers[0].fire_at == T0 + timedelta(hours=48) and ctx.timers[0].cancelled
    assert [c.name for c in ctx.calls] == ["send_approval_request", "apply_decision"]
    assert ctx.calls[0].input["instanceId"] == "inst-1"
    assert result["approved"] is True and ctx.statuses[-1] == {"state": "approved"}


def test_rejection_with_json_string_payload():
    ctx: Any = FakeContext(REQ)

    def reject(tasks):
        event = next(t for t in tasks if t.kind == "event")
        event.result = json.dumps({"approved": False, "by": "boss@example.com"})
        return event

    assert run(approval_workflow(ctx), reject)["approved"] is False
    assert ctx.statuses[-1] == {"state": "rejected"}


def test_timeout_escalates():
    ctx: Any = FakeContext({**REQ, "timeoutHours": 10_000})
    result = run(approval_workflow(ctx), lambda tasks: next(t for t in tasks if t.kind == "timer"))
    assert result["timedOut"] is True and [c.name for c in ctx.calls][-1] == "escalate"
    assert ctx.timers[0].fire_at == T0 + timedelta(days=30)  # 上限で丸める


def test_monitor_waits_then_continues_as_new():
    inp = {"jobId": "j1", "pollSeconds": 60, "expiresAt": (T0 + timedelta(hours=1)).isoformat()}
    ctx: Any = FakeContext(inp)
    assert run(job_monitor(ctx), on_any=None, activity=lambda t: {"jobId": "j1", "state": "Running"}) is None
    assert ctx.timers[0].fire_at == T0 + timedelta(seconds=60) and ctx.continued_with == inp


def test_monitor_finishes_on_terminal_state_and_on_expiry():
    inp = {"jobId": "j1", "expiresAt": (T0 + timedelta(hours=1)).isoformat()}
    ctx: Any = FakeContext(inp)
    out = run(job_monitor(ctx), None, activity=lambda t: {"jobId": "j1", "state": "Succeeded"} if t.name == "check_job_status" else None)
    assert out["state"] == "Succeeded" and ctx.calls[-1].name == "notify_job_result" and ctx.continued_with == "not-called"
    late: Any = FakeContext(inp, now=T0 + timedelta(hours=2))
    assert run(job_monitor(late), None)["state"] == "MonitorExpired"


def test_registered_functions():
    app = df.DFApp()
    app.register_functions(bp)
    names = {f.get_function_name() for f in app.get_functions()}
    assert {"approval_workflow", "job_monitor", "SubmitApprovalDecision", "StartJobMonitor", "StartApproval"} <= names


# ---- HTTP ----

class FakeClient:
    def __init__(self, runtime_status: Optional[Any] = df.OrchestrationRuntimeStatus.Running, inp=None):
        self.status = SimpleNamespace(runtime_status=runtime_status, input_=json.dumps(inp or REQ))
        self.events: list = []
        self.started: list = []

    async def get_status(self, instance_id, show_input=False):
        return self.status

    async def raise_event(self, instance_id, event_name, event_data=None):
        self.events.append((instance_id, event_name, event_data))

    async def start_new(self, name, instance_id=None, client_input=None):
        self.started.append((name, instance_id, client_input))
        return instance_id or "new-id"

    def create_check_status_response(self, req, instance_id):
        return func.HttpResponse(json.dumps({"id": instance_id}), status_code=202)


def decision_req(body, principal: Optional[str] = "Boss@example.com"):
    headers = {"Content-Type": "application/json"}
    if principal:
        headers["x-ms-client-principal-name"] = principal
    return func.HttpRequest("POST", "http://localhost/api/approvals/inst-1/decision", headers=headers,
                            route_params={"instance_id": "inst-1"}, body=json.dumps(body).encode())


def call(coro):
    return asyncio.run(coro)


def test_submit_decision_raises_event_for_the_approver():
    client = FakeClient()
    res = call(submit_decision(decision_req({"approved": True}), client))  # type: ignore[arg-type]
    assert res.status_code == 202
    assert client.events == [("inst-1", APPROVAL_EVENT, {"approved": True, "by": "boss@example.com"})]


def test_submit_decision_rejects_bad_requests():
    assert call(submit_decision(decision_req({"approved": True}, principal=None), FakeClient())).status_code == 401  # type: ignore[arg-type]
    assert call(submit_decision(decision_req({"approved": "yes"}), FakeClient())).status_code == 422  # type: ignore[arg-type]
    assert call(submit_decision(decision_req({"approved": True}, "other@example.com"), FakeClient())).status_code == 403  # type: ignore[arg-type]
    done = FakeClient(runtime_status=df.OrchestrationRuntimeStatus.Completed)
    assert call(submit_decision(decision_req({"approved": True}), done)).status_code == 409  # type: ignore[arg-type]
    missing = FakeClient(runtime_status=None)
    assert call(submit_decision(decision_req({"approved": True}), missing)).status_code == 404  # type: ignore[arg-type]
    assert done.events == [] and missing.events == []


def json_req(body):
    return func.HttpRequest("POST", "http://localhost/api/x", headers={"Content-Type": "application/json"},
                            body=json.dumps(body).encode())


def test_start_monitor_computes_expiry_and_prevents_duplicates():
    idle = FakeClient(runtime_status=None)
    res = call(start_monitor(json_req({"jobId": "j1", "maxHours": 2}), idle, now=T0))  # type: ignore[arg-type]
    assert res.status_code == 202
    name, instance_id, inp = idle.started[0]
    assert (name, instance_id) == ("job_monitor", "monitor-j1")
    assert inp["expiresAt"] == (T0 + timedelta(hours=2)).isoformat()
    busy = FakeClient(runtime_status=df.OrchestrationRuntimeStatus.Running)
    assert call(start_monitor(json_req({"jobId": "j1"}), busy)).status_code == 409  # type: ignore[arg-type]
    assert call(start_monitor(json_req({"jobId": "a/b"}), idle)).status_code == 422  # type: ignore[arg-type]


def test_start_approval_validates_input():
    client = FakeClient()
    assert call(start_approval(json_req({"requestId": "r1"}), client)).status_code == 422  # type: ignore[arg-type]
    assert call(start_approval(json_req(REQ), client)).status_code == 202  # type: ignore[arg-type]
