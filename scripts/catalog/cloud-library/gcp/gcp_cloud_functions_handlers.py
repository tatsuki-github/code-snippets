"""Cloud Run functions（Cloud Functions 第 2 世代）の Python ハンドラー（functions-framework）。

提供: HTTP 関数の本体（メソッド・Content-Type・JSON の検証と統一したエラー応答）、
CloudEvent の Pub/Sub メッセージ（messagePublished。base64 のデコード）、Cloud Storage のオブジェクト作成（finalized）。
エントリーポイントは main.py で ``@functions_framework.http`` / ``@functions_framework.cloud_event`` を付けた関数から
ここの本体を呼ぶか、http_entrypoint / pubsub_entrypoint / storage_entrypoint で作る（使用例を参照）。
本体が別関数なので、テストは Flask の request や CloudEvent を作って直接呼べる。
認証は実行サービスアカウント（ADC）。関数から他の GCP API を呼ぶときも鍵ファイルは使わない。
"""
from __future__ import annotations

import base64
import binascii
import datetime as dt
import json
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Optional, TypeVar

import flask
import functions_framework
from cloudevents.http import CloudEvent

logger = logging.getLogger(__name__)

In = TypeVar("In")

PUBSUB_PUBLISHED = "google.cloud.pubsub.topic.v1.messagePublished"
STORAGE_FINALIZED = "google.cloud.storage.object.v1.finalized"

#: (本文, ステータス, ヘッダー)。Flask / functions-framework がそのまま応答にする。
HttpResult = tuple[Any, int, dict[str, str]]


class HttpError(Exception):
    """呼び出し側に見せてよいエラー（status と code を応答に出す）。それ以外の例外は 500 で中身を隠す。"""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


class InvalidEventError(Exception):
    """形が不正なイベント。再試行しても直らないので、ハンドラーは例外にせず記録して正常終了する。"""


def _error(status: int, code: str, message: str, headers: Optional[dict[str, str]] = None) -> HttpResult:
    return {"error": {"code": code, "message": message}}, status, {"Content-Type": "application/json", **(headers or {})}


def handle_json_request(
    request: flask.Request,
    parse: Callable[[Any], In],
    handle: Callable[[In], Any],
    *,
    methods: tuple[str, ...] = ("POST",),
    success_status: int = 200,
) -> HttpResult:
    """Flask の request を検証して handle を呼び、(本文, ステータス, ヘッダー) を返す。

    parse が例外（HttpError 以外も）を投げたら 400、handle の HttpError はその status、それ以外は 500（内容は出さない）。
    """
    allow = {"Allow": ", ".join(methods)}
    if request.method == "OPTIONS":
        return "", 204, allow
    if request.method not in methods:
        return _error(405, "method_not_allowed", f"{request.method} は使えません", allow)
    has_body = request.method not in ("GET", "DELETE")
    if has_body and not request.is_json:
        return _error(415, "unsupported_media_type", "Content-Type は application/json にしてください")
    try:
        body = request.get_json(silent=True) if has_body else request.args.to_dict()
        if has_body and body is None:
            raise HttpError(400, "invalid_argument", "本文が JSON ではありません")
        data = parse(body)
    except HttpError as e:
        return _error(e.status, e.code, e.message)
    except Exception as e:  # noqa: BLE001 - 検証エラーはすべて 400
        return _error(400, "invalid_argument", str(e))
    try:
        out = handle(data)
    except HttpError as e:
        return _error(e.status, e.code, e.message)
    except Exception:  # noqa: BLE001
        logger.exception("HTTP 関数の処理に失敗しました")  # Cloud Logging に ERROR で出る（本文は出さない）
        return _error(500, "internal", "内部エラーが発生しました")
    return out, success_status, {"Content-Type": "application/json"}


# ---------- CloudEvent 共通 ----------


@dataclass
class EventGuards:
    """古すぎるイベントと重複を除く設定。"""

    #: 再試行を有効にした関数は最長 7 日失敗し続けるので、古いイベントは捨てる（既定 1 時間）。
    max_event_age: dt.timedelta = dt.timedelta(hours=1)
    #: 初めて見たイベント ID なら True（Firestore の create などで記録する）。
    first_seen: Optional[Callable[[str], bool]] = None
    now: Callable[[], dt.datetime] = field(default=lambda: dt.datetime.now(dt.timezone.utc))


def _parse_time(value: Any) -> Optional[dt.datetime]:
    """RFC 3339 の時刻を解析する（小数秒は 6 桁に切り詰める。Python 3.10 の fromisoformat に合わせる）。"""
    if not value:
        return None
    m = re.match(r"^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$", str(value))
    if not m:
        return None
    frac = f".{(m.group(2) or '0')[:6]:0<6}"
    tz = "+00:00" if m.group(3) == "Z" else m.group(3)
    return dt.datetime.fromisoformat(m.group(1) + frac + tz)


def _skip_reason(cloud_event: CloudEvent, g: EventGuards) -> Optional[str]:
    when = _parse_time(cloud_event.get("time"))
    if when is not None:
        if g.now() - when > g.max_event_age:
            return f"古いイベントを捨てました: {cloud_event['id']}"
    if g.first_seen is not None and not g.first_seen(cloud_event["id"]):
        return f"処理済みのイベントです: {cloud_event['id']}"
    return None


# ---------- Pub/Sub ----------


@dataclass(frozen=True)
class PubSubMessage:
    message_id: str
    data: bytes
    attributes: dict[str, str]
    publish_time: Optional[str] = None
    ordering_key: Optional[str] = None
    subscription: Optional[str] = None


_B64 = re.compile(r"^[A-Za-z0-9+/]*={0,2}$")


def decode_pubsub_event(cloud_event: CloudEvent) -> PubSubMessage:
    """messagePublished の CloudEvent から本文（base64）を厳密にデコードする。"""
    if cloud_event["type"] != PUBSUB_PUBLISHED:
        raise InvalidEventError(f"想定外のイベント種別です: {cloud_event['type']}")
    data = cloud_event.data if isinstance(cloud_event.data, dict) else {}
    msg = data.get("message")
    if not isinstance(msg, dict) or not msg.get("messageId"):
        raise InvalidEventError("message.messageId がありません")
    raw = msg.get("data") or ""
    if not isinstance(raw, str) or len(raw) % 4 or not _B64.match(raw):
        raise InvalidEventError(f"message.data が base64 ではありません: {msg['messageId']}")
    try:
        body = base64.b64decode(raw, validate=True)
    except binascii.Error as e:
        raise InvalidEventError(f"message.data が base64 ではありません: {msg['messageId']}") from e
    return PubSubMessage(
        message_id=str(msg["messageId"]),
        data=body,
        attributes=dict(msg.get("attributes") or {}),
        publish_time=msg.get("publishTime"),
        ordering_key=msg.get("orderingKey") or None,
        subscription=data.get("subscription"),
    )


def handle_pubsub_event(cloud_event: CloudEvent, handle: Callable[[PubSubMessage], None], guards: Optional[EventGuards] = None) -> bool:
    """Pub/Sub トリガーの本体。処理したら True、不正・古い・重複で捨てたら False。

    handle が投げた例外はそのまま投げる（関数が失敗し、再試行を有効にしていれば再配信される）。
    """
    g = guards or EventGuards()
    try:
        message = decode_pubsub_event(cloud_event)
    except InvalidEventError as e:
        logger.warning("%s", e)
        return False
    reason = _skip_reason(cloud_event, g)
    if reason:
        logger.warning("%s", reason)
        return False
    handle(message)
    return True


def decode_json_message(message: PubSubMessage) -> Any:
    """本文を JSON として解析する。不正なら InvalidEventError（再試行しない）。"""
    try:
        return json.loads(message.data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise InvalidEventError(f"メッセージ {message.message_id} は JSON ではありません") from e


# ---------- Cloud Storage ----------


@dataclass(frozen=True)
class StorageObject:
    bucket: str
    name: str
    size: int
    generation: str
    content_type: Optional[str] = None
    time_created: Optional[str] = None


def parse_storage_event(cloud_event: CloudEvent) -> StorageObject:
    """finalized の CloudEvent からオブジェクトの情報を取り出す（size・generation は文字列で届く）。"""
    if cloud_event["type"] != STORAGE_FINALIZED:
        raise InvalidEventError(f"想定外のイベント種別です: {cloud_event['type']}")
    d = cloud_event.data if isinstance(cloud_event.data, dict) else {}
    if not d.get("bucket") or not d.get("name") or not d.get("generation"):
        raise InvalidEventError("bucket / name / generation がありません")
    try:
        size = int(d.get("size") or 0)
    except ValueError as e:
        raise InvalidEventError(f"size が不正です: {d.get('size')}") from e
    if size < 0:
        raise InvalidEventError(f"size が不正です: {size}")
    return StorageObject(bucket=d["bucket"], name=d["name"], size=size, generation=str(d["generation"]), content_type=d.get("contentType"), time_created=d.get("timeCreated"))


def handle_storage_finalized(
    cloud_event: CloudEvent,
    handle: Callable[[StorageObject], None],
    *,
    prefix: str = "",
    max_size_bytes: Optional[int] = None,
    guards: Optional[EventGuards] = None,
) -> bool:
    """オブジェクト作成イベントの本体。処理したら True、対象外・不正で捨てたら False。

    同じバケットへ書き戻すと自分のイベントで無限に起動するので、出力は別の接頭辞か別のバケットにする。
    """
    g = guards or EventGuards()
    try:
        obj = parse_storage_event(cloud_event)
    except InvalidEventError as e:
        logger.warning("%s", e)
        return False
    if obj.name.endswith("/") or not obj.name.startswith(prefix):
        return False  # フォルダーの目印・対象外の接頭辞
    if max_size_bytes is not None and obj.size > max_size_bytes:
        logger.warning("大きすぎるため処理しません: gs://%s/%s（%d バイト）", obj.bucket, obj.name, obj.size)
        return False
    reason = _skip_reason(cloud_event, g)
    if reason:
        logger.warning("%s", reason)
        return False
    handle(obj)
    return True


# ---------- エントリーポイントの生成 ----------
# functions-framework は「関数名」で登録し、デプロイ時の --entry-point と同名のモジュール属性を呼ぶ。
# 生成した関数は main.py で同じ名前の変数に代入する（例: create_user = http_entrypoint("create_user", ...)）。


def http_entrypoint(
    name: str,
    parse: Callable[[Any], In],
    handle: Callable[[In], Any],
    *,
    methods: tuple[str, ...] = ("POST",),
    success_status: int = 200,
) -> Callable[[flask.Request], HttpResult]:
    def entry(request: flask.Request) -> HttpResult:
        return handle_json_request(request, parse, handle, methods=methods, success_status=success_status)

    entry.__name__ = entry.__qualname__ = name
    return functions_framework.http(entry)


def pubsub_entrypoint(name: str, handle: Callable[[PubSubMessage], None], guards: Optional[EventGuards] = None) -> Callable[[CloudEvent], None]:
    def entry(cloud_event: CloudEvent) -> None:
        handle_pubsub_event(cloud_event, handle, guards)

    entry.__name__ = entry.__qualname__ = name
    return functions_framework.cloud_event(entry)


def storage_entrypoint(
    name: str,
    handle: Callable[[StorageObject], None],
    *,
    prefix: str = "",
    max_size_bytes: Optional[int] = None,
    guards: Optional[EventGuards] = None,
) -> Callable[[CloudEvent], None]:
    def entry(cloud_event: CloudEvent) -> None:
        handle_storage_finalized(cloud_event, handle, prefix=prefix, max_size_bytes=max_size_bytes, guards=guards)

    entry.__name__ = entry.__qualname__ = name
    return functions_framework.cloud_event(entry)
