"""Durable Functions（Python v2）の「人の操作を待つ」パターンと「監視」パターン。

承認待ち（approval_workflow）:
  依頼を送る → wait_for_external_event と create_timer（期限）を task_any で競わせる。
  承認が先なら残ったタイマーを cancel（しないと期限まで終了しない）、期限が先ならエスカレーション。
承認の HTTP（POST /api/approvals/{instance_id}/decision）:
  実行中か・呼び出した人が承認者本人かを確かめてから raise_event で結果を届ける。
  本人確認は App Service 認証（Easy Auth）が付けるヘッダー x-ms-client-principal-name を使う
  （Easy Auth を有効にすると外部からこのヘッダーを偽装できない。無効のまま公開しないこと）。
監視（job_monitor）:
  状態を確認 → 終わっていなければタイマーで待って continue_as_new（履歴を毎回リセットして肥大化を防ぐ）。
  期限（expiresAt）は起動側で決めて入力に入れる（オーケストレーター内で現在時刻を取らない）。

オーケストレーターは決定的に書く（current_utc_datetime を使い、datetime.now()・I/O はアクティビティへ）。
このファイルでは from __future__ import annotations を使わない（ワーカーがバインドの型注釈を実体で検査する）。
"""
import json
import logging
from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from typing import Any, Optional, cast

import azure.durable_functions as df
import azure.functions as func
from azure.durable_functions.models.Task import TimerTask

log = logging.getLogger(__name__)
bp = df.Blueprint()

APPROVAL_EVENT = "ApprovalDecision"
MAX_TIMEOUT_HOURS = 24 * 30
Orchestration = Generator[Any, Any, Any]
_ACTIVE = {df.OrchestrationRuntimeStatus.Pending, df.OrchestrationRuntimeStatus.Running}


# ---- アクティビティ ----

@bp.activity_trigger(input_name="request")
def send_approval_request(request: dict) -> None:
    # 実際はメールや Teams に承認リンクを送る（instanceId を含める）
    log.info("承認依頼: request_id=%s approver=%s", request.get("requestId"), request.get("approver"))


@bp.activity_trigger(input_name="decision")
def apply_decision(decision: dict) -> dict:
    return {**decision, "applied": True}


@bp.activity_trigger(input_name="request")
def escalate(request: dict) -> None:
    log.warning("承認期限切れ: request_id=%s", request.get("requestId"))


@bp.activity_trigger(input_name="job_id")
def check_job_status(job_id: str) -> dict:
    return {"jobId": job_id, "state": "Running"}  # 実際は外部ジョブの API を呼ぶ


@bp.activity_trigger(input_name="result")
def notify_job_result(result: dict) -> None:
    log.info("ジョブ結果: %s", result)


# ---- オーケストレーター ----

def approval_workflow(context: df.DurableOrchestrationContext) -> Orchestration:
    """入力: {"requestId": "...", "approver": "user@example.com", "timeoutHours": 72}。"""
    req = context.get_input() or {}
    hours = min(float(req.get("timeoutHours", 72)), MAX_TIMEOUT_HOURS)
    yield context.call_activity("send_approval_request", {**req, "instanceId": context.instance_id})
    context.set_custom_status({"state": "waiting", "approver": req.get("approver")})

    timer = cast(TimerTask, context.create_timer(context.current_utc_datetime + timedelta(hours=hours)))
    decision_task = context.wait_for_external_event(APPROVAL_EVENT)
    winner = yield context.task_any([decision_task, timer])

    if winner is decision_task:
        if not timer.is_completed:
            timer.cancel()  # 残ったタイマーがあるとインスタンスが期限まで完了しない
        decision = _as_dict(decision_task.result)
        approved = decision.get("approved") is True
        result = yield context.call_activity(
            "apply_decision", {"requestId": req.get("requestId"), "approved": approved, "by": decision.get("by")}
        )
        context.set_custom_status({"state": "approved" if approved else "rejected"})
        return result
    yield context.call_activity("escalate", req)
    context.set_custom_status({"state": "timed_out"})
    return {"requestId": req.get("requestId"), "approved": False, "timedOut": True}


def job_monitor(context: df.DurableOrchestrationContext) -> Orchestration:
    """入力: {"jobId": "...", "pollSeconds": 60, "expiresAt": "2026-11-28T12:00:00+00:00"}。"""
    inp = context.get_input() or {}
    now = context.current_utc_datetime
    expires_at = datetime.fromisoformat(inp["expiresAt"])
    if now >= expires_at:
        yield context.call_activity("notify_job_result", {"jobId": inp["jobId"], "state": "MonitorExpired"})
        return {"jobId": inp["jobId"], "state": "MonitorExpired"}

    status = yield context.call_activity("check_job_status", inp["jobId"])
    if status.get("state") in ("Succeeded", "Failed", "Canceled"):
        yield context.call_activity("notify_job_result", status)
        return status

    poll = max(10, int(inp.get("pollSeconds", 60)))
    yield context.create_timer(min(now + timedelta(seconds=poll), expires_at))
    context.continue_as_new(inp)  # 同じ入力で新しい周回を始める（履歴はリセットされる）
    return None


for _fn in (approval_workflow, job_monitor):
    bp.orchestration_trigger(context_name="context", orchestration=_fn.__name__)(_fn)


def _as_dict(value: Any) -> dict:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return {}
    return value if isinstance(value, dict) else {}


# ---- HTTP ----

def _json(body: Any, status: int) -> func.HttpResponse:
    return func.HttpResponse(json.dumps(body, ensure_ascii=False), status_code=status, mimetype="application/json")


def _problem(status: int, title: str) -> func.HttpResponse:
    return func.HttpResponse(
        json.dumps({"type": "about:blank", "title": title, "status": status}, ensure_ascii=False),
        status_code=status, mimetype="application/problem+json", charset="utf-8",
    )


async def submit_decision(req: func.HttpRequest, client: df.DurableOrchestrationClient) -> func.HttpResponse:
    instance_id = req.route_params.get("instance_id", "")
    caller = (req.headers.get("x-ms-client-principal-name") or "").strip().lower()
    if not caller:
        return _problem(401, "サインインが必要です（App Service 認証を有効にしてください）")
    try:
        body = req.get_json()
    except ValueError:
        return _problem(400, "本文が JSON として読めません")
    if not isinstance(body, dict) or not isinstance(body.get("approved"), bool):
        return _problem(422, "approved（true / false）が必要です")
    status = await client.get_status(instance_id, show_input=True)
    if status is None or status.runtime_status is None:
        return _problem(404, "承認依頼が見つかりません")
    if status.runtime_status not in _ACTIVE:
        return _problem(409, "この承認依頼は既に終わっています")
    approver = str(_as_dict(status.input_).get("approver", "")).strip().lower()
    if approver != caller:
        return _problem(403, "この依頼の承認者ではありません")
    await client.raise_event(instance_id, APPROVAL_EVENT, {"approved": body["approved"], "by": caller})
    return _json({"instanceId": instance_id, "accepted": True}, 202)


async def start_monitor(req: func.HttpRequest, client: df.DurableOrchestrationClient,
                        now: Optional[datetime] = None) -> func.HttpResponse:
    try:
        body = req.get_json()
    except ValueError:
        return _problem(400, "本文が JSON として読めません")
    job_id = body.get("jobId") if isinstance(body, dict) else None
    if not isinstance(job_id, str) or not job_id or any(c in job_id for c in "/\\#?"):
        return _problem(422, "jobId が必要です（/ \\ # ? は使えません）")
    hours = min(float(body.get("maxHours", 6)), 72)
    started = now or datetime.now(timezone.utc)  # クライアント関数では現在時刻を使ってよい
    inp = {"jobId": job_id, "pollSeconds": int(body.get("pollSeconds", 60)),
           "expiresAt": (started + timedelta(hours=hours)).isoformat()}
    instance_id = f"monitor-{job_id}"  # ジョブごとに 1 つ
    existing = await client.get_status(instance_id)
    # 既定（host.json の overridableExistingInstanceStates=AnyState）では実行中でも上書きされるので先に確かめる
    if existing is not None and existing.runtime_status in _ACTIVE | {df.OrchestrationRuntimeStatus.ContinuedAsNew}:
        return _problem(409, f"{instance_id} は監視中です")
    await client.start_new("job_monitor", instance_id, inp)
    return client.create_check_status_response(req, instance_id)


async def start_approval(req: func.HttpRequest, client: df.DurableOrchestrationClient) -> func.HttpResponse:
    try:
        body = req.get_json()
    except ValueError:
        return _problem(400, "本文が JSON として読めません")
    if not isinstance(body, dict) or not body.get("requestId") or not body.get("approver"):
        return _problem(422, "requestId と approver が必要です")
    instance_id = await client.start_new("approval_workflow", None, body)
    return client.create_check_status_response(req, instance_id)


@bp.function_name("StartApproval")
@bp.route(route="approvals", methods=[func.HttpMethod.POST], auth_level=func.AuthLevel.FUNCTION)
@bp.durable_client_input(client_name="client")
async def http_start_approval(req: func.HttpRequest, client) -> func.HttpResponse:
    return await start_approval(req, client)


@bp.function_name("SubmitApprovalDecision")
@bp.route(route="approvals/{instance_id}/decision", methods=[func.HttpMethod.POST], auth_level=func.AuthLevel.ANONYMOUS)
@bp.durable_client_input(client_name="client")
async def http_submit_decision(req: func.HttpRequest, client) -> func.HttpResponse:
    # 関数キーではなく Easy Auth のサインインで守る（承認者がブラウザーから押すため）
    return await submit_decision(req, client)


@bp.function_name("StartJobMonitor")
@bp.route(route="monitors", methods=[func.HttpMethod.POST], auth_level=func.AuthLevel.FUNCTION)
@bp.durable_client_input(client_name="client")
async def http_start_monitor(req: func.HttpRequest, client) -> func.HttpResponse:
    return await start_monitor(req, client)
