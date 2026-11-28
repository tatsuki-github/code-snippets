"""AWS Lambda（Python ランタイム）のハンドラーの雛形。標準ライブラリのみ。

- API Gateway HTTP API（ペイロード v2）: JSON 本文の検証（base64・Content-Type・サイズ）・HttpError → JSON のエラー応答・想定外は 500（requestId 付き）。
- S3 イベント通知: キーの URL デコード（'+' は空白）・テストイベント（Records なし）の無視・失敗があれば最後に投げて再試行させる。
- EventBridge のスケジュール: 予定時刻と残り時間を渡す。
- SQS: batchItemFailures で部分失敗を返す（イベントソースマッピングで ReportBatchItemFailures を有効にする）。FIFO は最初の失敗以降を全部返す。
boto3 のクライアントはハンドラーの外（モジュールの読み込み時）で作り、ウォームスタートで使い回す。
"""
from __future__ import annotations

import base64
import functools
import json
import logging
import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Callable, Mapping, Optional, Protocol, TypeVar
from urllib.parse import unquote_plus

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)
T = TypeVar("T")
Event = Mapping[str, Any]


class LambdaContext(Protocol):
    aws_request_id: str

    def get_remaining_time_in_millis(self) -> int: ...


class HttpError(Exception):
    """呼び出し側の誤り。status と code がそのまま応答になる（message は利用者に見せてよい文にする）。"""

    def __init__(self, status: int, code: str, message: str, details: Any = None) -> None:
        super().__init__(message)
        self.status, self.code, self.message, self.details = status, code, message, details


def json_response(status: int, body: Any, headers: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json; charset=utf-8", **(headers or {})},
        "body": "" if status == 204 else json.dumps(body, ensure_ascii=False, default=str),
    }


def parse_json_body(event: Event, validate: Callable[[Any], T], max_bytes: int = 1024 * 1024) -> T:
    """本文を JSON として読み、validate に通す（pydantic の Model.model_validate 等を渡せる）。v2 のヘッダー名は小文字。"""
    ct = (event.get("headers") or {}).get("content-type", "")
    if not re.match(r"^application/(.+\+)?json\b", ct, re.I):
        raise HttpError(415, "unsupported_media_type", "Content-Type は application/json にしてください")
    raw_body = event.get("body") or ""
    raw = base64.b64decode(raw_body) if event.get("isBase64Encoded") else raw_body.encode("utf-8")
    if len(raw) > max_bytes:
        raise HttpError(413, "payload_too_large", f"本文は {max_bytes} バイトまでです")
    try:
        value = json.loads(raw)
    except ValueError:
        raise HttpError(400, "invalid_json", "本文が JSON として読めません") from None
    try:
        return validate(value)
    except HttpError:
        raise
    except Exception as e:  # noqa: BLE001 - 検証の失敗はすべて 400 にする
        raise HttpError(400, "validation_failed", "入力が不正です", str(e)) from None


def http_handler(fn: Callable[[Event, LambdaContext], Any], *, allow_origin: Optional[str] = None) -> Callable[[Event, LambdaContext], dict[str, Any]]:
    """HTTP API（v2）のハンドラーを作る。fn は (status, body) のタプル・完成した応答（statusCode を含む dict）・本文のどれかを返す。"""
    extra = {"access-control-allow-origin": allow_origin, "vary": "origin"} if allow_origin else {}

    @functools.wraps(fn)
    def handler(event: Event, context: LambdaContext) -> dict[str, Any]:
        try:
            r = fn(event, context)
            if isinstance(r, dict) and isinstance(r.get("statusCode"), int):
                return {**r, "headers": {**extra, **(r.get("headers") or {})}}
            if isinstance(r, tuple):
                return json_response(r[0], r[1], extra)
            return json_response(200, r, extra)
        except HttpError as e:
            if e.status >= 500:
                logger.error(json.dumps({"msg": e.message, "requestId": context.aws_request_id, "code": e.code}))
            err: dict[str, Any] = {"code": e.code, "message": e.message}
            if e.details is not None:
                err["details"] = e.details
            return json_response(e.status, {"error": err}, extra)
        except Exception:  # noqa: BLE001 - 中身は返さず、requestId で CloudWatch Logs を引けるようにする
            logger.exception("想定外のエラー requestId=%s path=%s", context.aws_request_id, event.get("rawPath"))
            return json_response(500, {"error": {"code": "internal_error", "message": "サーバーでエラーが発生しました", "requestId": context.aws_request_id}}, extra)

    return handler


@dataclass(frozen=True)
class S3ObjectRef:
    bucket: str
    key: str
    size: int
    event_name: str
    version_id: Optional[str] = None
    sequencer: Optional[str] = None


def decode_s3_key(key: str) -> str:
    """S3 の通知のキーは URL エンコード（空白は '+'）されて届く。デコードしないと日本語・空白入りのキーで NoSuchKey になる。"""
    return unquote_plus(key)


def s3_objects_from_event(event: Event) -> list[S3ObjectRef]:
    out = []
    for r in event.get("Records") or []:  # 通知の設定時に届く s3:TestEvent には Records が無い
        obj = r["s3"]["object"]
        out.append(S3ObjectRef(
            bucket=r["s3"]["bucket"]["name"], key=decode_s3_key(obj["key"]), size=int(obj.get("size", 0)),
            event_name=r.get("eventName", ""), version_id=obj.get("versionId"), sequencer=obj.get("sequencer"),
        ))
    return out


def s3_handler(fn: Callable[[S3ObjectRef, LambdaContext], None]) -> Callable[[Event, LambdaContext], None]:
    """S3 通知のハンドラー。全レコードを試し、1 つでも失敗したら最後に投げる（非同期呼び出しの再試行で全件が再実行されるので冪等に）。"""

    @functools.wraps(fn)
    def handler(event: Event, context: LambdaContext) -> None:
        failed = []
        for obj in s3_objects_from_event(event):
            try:
                fn(obj, context)
            except Exception:  # noqa: BLE001
                failed.append(obj.key)
                logger.exception("S3 オブジェクトの処理に失敗 requestId=%s s3://%s/%s", context.aws_request_id, obj.bucket, obj.key)
        if failed:
            raise RuntimeError(f"{len(failed)} 件の S3 オブジェクトの処理に失敗しました")

    return handler


@dataclass(frozen=True)
class ScheduledInfo:
    scheduled_at: datetime  # 予定時刻（実行が遅れても同じ値なので、冪等キーに使える）
    rule: Optional[str]
    remaining_ms: Callable[[], int]


def scheduled_handler(fn: Callable[[ScheduledInfo, LambdaContext], None]) -> Callable[[Event, LambdaContext], None]:
    @functools.wraps(fn)
    def handler(event: Event, context: LambdaContext) -> None:
        resources = event.get("resources") or []
        info = ScheduledInfo(
            scheduled_at=datetime.fromisoformat(str(event["time"]).replace("Z", "+00:00")),
            rule=resources[0] if resources else None, remaining_ms=context.get_remaining_time_in_millis,
        )
        logger.info("スケジュール実行 requestId=%s scheduledAt=%s rule=%s", context.aws_request_id, event["time"], info.rule)
        fn(info, context)

    return handler


def sqs_handler(
    fn: Callable[[Any, Mapping[str, Any], LambdaContext], None], *, parse: Callable[[str], Any] = json.loads, fifo: bool = False,
) -> Callable[[Event, LambdaContext], dict[str, list[dict[str, str]]]]:
    """SQS のハンドラー。成功したレコードだけが削除され、batchItemFailures の分は再配信される（解釈の失敗も含む）。"""

    @functools.wraps(fn)
    def handler(event: Event, context: LambdaContext) -> dict[str, list[dict[str, str]]]:
        failures: list[dict[str, str]] = []
        for record in event.get("Records") or []:
            if fifo and failures:  # 順序を守るため、最初の失敗以降は処理せず返す
                failures.append({"itemIdentifier": record["messageId"]})
                continue
            try:
                fn(parse(record["body"]), record, context)
            except Exception:  # noqa: BLE001
                failures.append({"itemIdentifier": record["messageId"]})
                logger.warning(
                    "SQS レコードの処理に失敗 requestId=%s messageId=%s receiveCount=%s", context.aws_request_id, record["messageId"],
                    record.get("attributes", {}).get("ApproximateReceiveCount"), exc_info=True,
                )
        return {"batchItemFailures": failures}

    return handler
