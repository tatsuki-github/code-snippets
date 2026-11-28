"""Azure Functions（Python v2）のトリガーとバインドを Blueprint でまとめた例。接続は ID ベース（キー・接続文字列なし）。

関数:
  EnqueueDailyWork  タイマー → キュー出力（queue_output）で作業を投入。past_due（停止中に予定時刻を過ぎた）を記録。
  ProcessWorkItem   Storage キュー → 処理。dequeue_count を見て、恒久的な失敗は自分で -poison キューへ送る。
  OnUpload          Blob トリガー（source=EventGrid。ポーリングより速く、Flex Consumption ではこれが必須）。
  OnOrderMessage    Service Bus キュー。例外を投げると abandon → MaxDeliveryCount 超でデッドレター。
  OnOrderChanged    Cosmos DB 変更フィード（拡張 v4 の引数名: connection / container_name / lease_container_name）。

ID ベース接続のアプリ設定（connection="WorkQueue" なら接頭辞は WorkQueue__）:
  AzureWebJobsStorage__accountName      = <ホスト用ストレージアカウント名>
  WorkQueue__queueServiceUri            = https://<account>.queue.core.windows.net
  UploadStorage__blobServiceUri         = https://<account>.blob.core.windows.net
  UploadStorage__queueServiceUri        = https://<account>.queue.core.windows.net   （Blob トリガーは受領記録にキューも使う）
  ServiceBusConnection__fullyQualifiedNamespace = <namespace>.servicebus.windows.net
  CosmosDbConnection__accountEndpoint   = https://<account>.documents.azure.com:443/
  ユーザー割り当て ID なら各接頭辞に __credential=managedidentity と __clientId=<クライアント ID> を足す。
必要なロール（関数アプリの ID に）:
  キュー: 「ストレージ キュー データ メッセージ プロセッサ」+「… メッセージ送信者」（出力・-poison 送信）
  Blob トリガー: 「ストレージ BLOB データ所有者」+「ストレージ キュー データ共同作成者」
  Service Bus: 「Azure Service Bus データ受信者」、Cosmos DB: データプレーンの「組み込みデータ共同作成者」
  （リース用コンテナーは RBAC では自動作成できないので、先に作っておく）。
処理は少なくとも 1 回（重複あり）で届くので、どのハンドラーも冪等に作る。

注意: このファイルでは from __future__ import annotations を使わない（ワーカーがバインドの型注釈を実体で検査する）。
出力の複数メッセージは typing.List[str] で書く（組み込みの list[str] は検査を通らない）。
"""
import json
import logging
from datetime import datetime, timezone
from typing import Any, List, Optional

import azure.functions as func

log = logging.getLogger(__name__)
bp = func.Blueprint()

WORK_QUEUE = "work-items"
POISON_QUEUE = f"{WORK_QUEUE}-poison"  # ランタイムが maxDequeueCount 超で移す先と同じ名前
MAX_DEQUEUE_COUNT = 5  # host.json の extensions.queues.maxDequeueCount（既定 5）と合わせる
MAX_BLOB_BYTES = 50 * 1024 * 1024


class PermanentError(Exception):
    """何度やっても失敗する入力（形式不正など）。再試行させずに退避する。"""


# ---- 業務ロジック（トリガーから切り離してテストしやすくする） ----

def plan_work_items(now: datetime, tenants: list[str]) -> list[str]:
    """テナントごとの作業メッセージ（JSON 文字列）。id に日付を入れて、二重投入しても処理側で弾けるようにする。"""
    day = now.strftime("%Y-%m-%d")
    return [json.dumps({"id": f"{t}:{day}", "tenant": t, "date": day}) for t in tenants]


def handle_work_item(body: str) -> dict[str, Any]:
    try:
        item = json.loads(body)
    except ValueError as e:
        raise PermanentError(f"JSON として読めません: {e}") from e
    if not isinstance(item, dict) or not item.get("tenant"):
        raise PermanentError("tenant がありません")
    # ここで集計・外部 API 呼び出しなど（一時的な失敗は例外を投げれば再試行される）
    return {"id": item.get("id"), "status": "done"}


# ---- トリガー ----

@bp.function_name("EnqueueDailyWork")
@bp.timer_trigger(arg_name="timer", schedule="0 0 18 * * *", run_on_startup=False, use_monitor=True)  # UTC 18:00 = JST 3:00
@bp.queue_output(arg_name="out", queue_name=WORK_QUEUE, connection="WorkQueue")
def enqueue_daily_work(timer: func.TimerRequest, out: func.Out[List[str]]) -> None:
    if timer.past_due:
        # 停止・デプロイ中に予定時刻を過ぎた。use_monitor=True なら起動後に 1 回だけ追いつき実行される。
        log.warning("予定時刻を過ぎてから実行されています（past_due）")
    tenants = ["tenant-a", "tenant-b"]  # 実際は設定や DB から読む
    out.set(plan_work_items(datetime.now(timezone.utc), tenants))  # リストを渡すと 1 件ずつのメッセージになる


@bp.function_name("ProcessWorkItem")
@bp.queue_trigger(arg_name="msg", queue_name=WORK_QUEUE, connection="WorkQueue")
@bp.queue_output(arg_name="poison", queue_name=POISON_QUEUE, connection="WorkQueue")
def process_work_item(msg: func.QueueMessage, poison: func.Out[str]) -> None:
    body = msg.get_body().decode("utf-8", errors="replace")
    attempt = msg.dequeue_count or 1
    try:
        result = handle_work_item(body)
        log.info("処理しました: id=%s attempt=%s", result["id"], attempt)
    except PermanentError as e:
        # 再試行しても無駄なので、5 回待たずに -poison へ退避して正常終了する（例外を投げると再試行される）。
        poison.set(json.dumps({"reason": str(e), "messageId": msg.id, "body": body}, ensure_ascii=False))
        log.error("恒久的な失敗のため退避しました: messageId=%s reason=%s", msg.id, e)
    except Exception:
        if attempt >= MAX_DEQUEUE_COUNT:
            log.error("最後の試行も失敗しました（ランタイムが %s へ移します）: messageId=%s", POISON_QUEUE, msg.id)
        raise  # 可視性タイムアウト後に再配信される


@bp.function_name("OnUpload")
@bp.blob_trigger(arg_name="blob", path="uploads/{name}", connection="UploadStorage", source=func.BlobSource.EVENT_GRID)
def on_upload(blob: func.InputStream) -> None:
    """Event Grid のサブスクリプション（エンドポイントは blobs_extension の Webhook）を別途作成する。"""
    size = blob.length or 0
    if size > MAX_BLOB_BYTES:
        log.warning("大きすぎるので処理しません: name=%s size=%s", blob.name, size)
        return
    data = blob.read()
    log.info("アップロードを処理しました: name=%s bytes=%s", blob.name, len(data))


@bp.function_name("OnOrderMessage")
@bp.service_bus_queue_trigger(arg_name="msg", queue_name="orders", connection="ServiceBusConnection")
def on_order_message(msg: func.ServiceBusMessage) -> None:
    """正常終了で complete、例外で abandon（自動）。delivery_count が MaxDeliveryCount を超えるとデッドレター。"""
    order = parse_json_or_none(msg.get_body())
    if order is None:
        # 形式不正は再試行しても直らない。例外を投げずにログを残して捨てる（または別キューへ）。
        log.error("JSON ではないメッセージを破棄: message_id=%s", msg.message_id)
        return
    log.info("注文を処理: message_id=%s delivery_count=%s", msg.message_id, msg.delivery_count)


@bp.function_name("OnOrderChanged")
@bp.cosmos_db_trigger(
    arg_name="docs",
    connection="CosmosDbConnection",
    database_name="app",
    container_name="orders",
    lease_container_name="leases",
    create_lease_container_if_not_exists=False,  # RBAC（データプレーン）ではコンテナーを作れない
)
def on_order_changed(docs: func.DocumentList) -> None:
    """変更フィード（最新版モード）。削除は流れてこないので、論理削除フラグで表す。"""
    for doc in docs:
        item = dict(doc)
        log.info("変更を検知: id=%s status=%s", item.get("id"), item.get("status"))


def parse_json_or_none(body: bytes) -> Optional[Any]:
    try:
        return json.loads(body)
    except (ValueError, UnicodeDecodeError):
        return None
