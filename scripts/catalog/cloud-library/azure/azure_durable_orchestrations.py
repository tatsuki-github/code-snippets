"""Durable Functions（Python v2 / azure-functions-durable）の基本パターンを df.Blueprint で書く。

- 関数チェーン（order_chain）: 検証 → 在庫引当 → 決済。外部に触る手順は call_activity_with_retry で再試行する。
- ファンアウト/ファンイン（fan_out_fan_in）: 最大 max_parallel 件ずつ並列に実行して集約（一度に大量に投げない）。
- サブオーケストレーション（process_batches）: バッチごとに子インスタンスを起動（ID を決めておくと追跡しやすい）。
- HTTP スターター: POST /api/orchestrators/{name} で起動し、create_check_status_response（202 + 状態 URL）を返す。
  ?instanceId= を付けると、同じ ID が実行中なら 409 にして二重起動を防ぐ（シングルトン）。

オーケストレーターは再生（リプレイ）されるので決定的に書く: datetime.now()・uuid・乱数・I/O・sleep を使わず、
context.current_utc_datetime / context.new_uuid() / アクティビティ を使う。ログは context.is_replaying を見て出す。
このファイルでは from __future__ import annotations を使わない（ワーカーがバインドの型注釈を実体で検査する）。
"""
import json
import logging
from collections.abc import Generator
from typing import Any, Optional

import azure.durable_functions as df
import azure.functions as func

log = logging.getLogger(__name__)
bp = df.Blueprint()

# 失敗したら 5 秒おきに、初回を含めて最大 3 回。Python の RetryOptions は間隔の係数を指定できない（一定間隔）。
RETRY = df.RetryOptions(first_retry_interval_in_milliseconds=5_000, max_number_of_attempts=3)
DEFAULT_MAX_PARALLEL = 10
STARTABLE = {"order_chain", "fan_out_fan_in", "process_batches"}  # HTTP から起動してよいもの

Orchestration = Generator[Any, Any, Any]


# ---- アクティビティ（ここで I/O をする。再試行されるので冪等に） ----

@bp.activity_trigger(input_name="order")
def validate_order(order: dict) -> dict:
    if not order.get("orderId") or not order.get("items"):
        raise ValueError("orderId と items が必要です")  # 再試行しても直らないので call_activity（再試行なし）で呼ぶ
    return {**order, "validated": True}


@bp.activity_trigger(input_name="order")
def reserve_stock(order: dict) -> dict:
    return {**order, "reservationId": f"rsv-{order['orderId']}"}  # 実際は在庫 API（orderId を冪等キーに）


@bp.activity_trigger(input_name="order")
def charge_payment(order: dict) -> dict:
    return {**order, "paymentId": f"pay-{order['orderId']}"}  # 実際は決済 API（冪等キーを必ず渡す）


@bp.activity_trigger(input_name="batch_id")
def list_items(batch_id: str) -> list:
    return [f"{batch_id}-{i}" for i in range(25)]  # 実際は DB や Blob の一覧


@bp.activity_trigger(input_name="item")
def process_item(item: str) -> dict:
    return {"item": item, "ok": True}


# ---- オーケストレーター ----

def order_chain(context: df.DurableOrchestrationContext) -> Orchestration:
    order = context.get_input()
    validated = yield context.call_activity("validate_order", order)
    context.set_custom_status({"step": "reserving"})
    reserved = yield context.call_activity_with_retry("reserve_stock", RETRY, validated)
    context.set_custom_status({"step": "charging"})
    charged = yield context.call_activity_with_retry("charge_payment", RETRY, reserved)
    context.set_custom_status({"step": "done"})
    return charged


def fan_out_fan_in(context: df.DurableOrchestrationContext) -> Orchestration:
    """入力: {"batchId": "...", "maxParallel": 10}。max_parallel 件ずつ task_all で待つ。"""
    inp = context.get_input() or {}
    max_parallel = max(1, int(inp.get("maxParallel", DEFAULT_MAX_PARALLEL)))
    items = yield context.call_activity("list_items", inp["batchId"])
    results: list = []
    for start in range(0, len(items), max_parallel):
        chunk = items[start : start + max_parallel]
        tasks = [context.call_activity_with_retry("process_item", RETRY, it) for it in chunk]
        results.extend((yield context.task_all(tasks)))  # 1 件でも最後まで失敗すると例外になる
        context.set_custom_status({"processed": len(results), "total": len(items)})
    if not context.is_replaying:
        log.info("batch %s: %s 件処理", inp["batchId"], len(results))
    return {"batchId": inp["batchId"], "total": len(results), "failed": sum(1 for r in results if not r.get("ok"))}


def process_batches(context: df.DurableOrchestrationContext) -> Orchestration:
    """入力: {"batchIds": [...]}。バッチごとに子オーケストレーションを起動して結果を集める。"""
    inp = context.get_input() or {}
    tasks = [
        context.call_sub_orchestrator(
            "fan_out_fan_in", {"batchId": b, "maxParallel": inp.get("maxParallel", DEFAULT_MAX_PARALLEL)},
            instance_id=f"{context.instance_id}-{b}",  # 決定的な子 ID（再生でも同じになる）
        )
        for b in inp.get("batchIds", [])
    ]
    results = yield context.task_all(tasks)
    return {"batches": len(results), "total": sum(r["total"] for r in results)}


# 生成関数はそのまま残し（テストで直接動かす）、Blueprint にはオーケストレーターとして登録する。
for _fn in (order_chain, fan_out_fan_in, process_batches):
    bp.orchestration_trigger(context_name="context", orchestration=_fn.__name__)(_fn)


# ---- HTTP スターター ----

def _problem(status: int, title: str) -> func.HttpResponse:
    return func.HttpResponse(
        json.dumps({"type": "about:blank", "title": title, "status": status}, ensure_ascii=False),
        status_code=status, mimetype="application/problem+json", charset="utf-8",
    )


async def start_orchestration(req: func.HttpRequest, client: df.DurableOrchestrationClient) -> func.HttpResponse:
    name = req.route_params.get("name", "")
    if name not in STARTABLE:
        return _problem(404, f"オーケストレーション {name!r} はありません")
    payload: Optional[Any] = None
    if req.get_body():
        try:
            payload = req.get_json()
        except ValueError:
            return _problem(400, "本文が JSON として読めません")
    instance_id = req.params.get("instanceId") or None
    if instance_id:
        if any(c in instance_id for c in "/\\#?") or len(instance_id) > 100:
            return _problem(400, "instanceId に / \\ # ? は使えません（100 文字以内）")
        status = await client.get_status(instance_id)
        running = {df.OrchestrationRuntimeStatus.Pending, df.OrchestrationRuntimeStatus.Running,
                   df.OrchestrationRuntimeStatus.ContinuedAsNew}
        if status is not None and status.runtime_status in running:
            return _problem(409, f"instanceId={instance_id} は実行中です")
    instance_id = await client.start_new(name, instance_id, payload)
    log.info("started %s instance_id=%s", name, instance_id)
    return client.create_check_status_response(req, instance_id)


@bp.function_name("StartOrchestration")
@bp.route(route="orchestrators/{name}", methods=[func.HttpMethod.POST], auth_level=func.AuthLevel.FUNCTION)
@bp.durable_client_input(client_name="client")
async def http_start(req: func.HttpRequest, client) -> func.HttpResponse:
    # client は実行時に DurableOrchestrationClient へ変換される（ワーカーの制約で型注釈は付けない）
    return await start_orchestration(req, client)
