"""aws_lambda_handlers のテスト（Lambda の実イベントの形を手で作って渡す）。"""
from __future__ import annotations

import base64
import json
import logging
from typing import Any

import pytest

from aws_lambda_handlers import (
    HttpError, decode_s3_key, http_handler, json_response, parse_json_body, s3_handler, s3_objects_from_event, scheduled_handler, sqs_handler,
)


class Ctx:
    aws_request_id = "req-123"

    def get_remaining_time_in_millis(self) -> int:
        return 12_345


CTX = Ctx()


def http_event(**kw: Any) -> dict[str, Any]:
    return {"version": "2.0", "routeKey": "POST /items", "rawPath": "/items", "isBase64Encoded": False, "headers": {"content-type": "application/json"}, "requestContext": {}, **kw}


def validate_item(v: Any) -> dict[str, str]:
    if not isinstance(v, dict) or not isinstance(v.get("name"), str) or not v["name"]:
        raise ValueError("name は必須です")
    return {"name": v["name"]}


create = http_handler(lambda e, c: (201, parse_json_body(e, validate_item)), allow_origin="https://app.example.com")


def test_http_は検証済みの_JSON_と_CORS_を返す():
    r = create(http_event(body='{"name":"a"}'), CTX)
    assert r["statusCode"] == 201 and json.loads(r["body"]) == {"name": "a"}
    assert r["headers"]["access-control-allow-origin"] == "https://app.example.com"
    r2 = create(http_event(body=base64.b64encode('{"name":"日本"}'.encode()).decode(), isBase64Encoded=True), CTX)
    assert json.loads(r2["body"]) == {"name": "日本"}


@pytest.mark.parametrize(
    "event,status,code",
    [
        (http_event(headers={"content-type": "text/plain"}, body="x"), 415, "unsupported_media_type"),
        (http_event(body="{"), 400, "invalid_json"),
        (http_event(body="{}"), 400, "validation_failed"),
    ],
)
def test_http_の入力エラー(event, status, code):
    r = create(event, CTX)
    assert r["statusCode"] == status and json.loads(r["body"])["error"]["code"] == code


def test_http_の_413_と_HttpError_と完成した応答():
    big = http_handler(lambda e, c: parse_json_body(e, lambda v: v, max_bytes=10))
    assert big(http_event(body='{"name":"0123456789"}'), CTX)["statusCode"] == 413
    def not_found(e: Any, c: Any) -> Any:
        raise HttpError(404, "not_found", "見つかりません")

    assert http_handler(not_found)(http_event(), CTX)["statusCode"] == 404
    raw = http_handler(lambda e, c: {"statusCode": 302, "headers": {"location": "/x"}})
    assert raw(http_event(), CTX) == {"statusCode": 302, "headers": {"location": "/x"}}
    assert json_response(204, None)["body"] == ""


def test_http_の想定外の例外は中身を出さない(caplog):
    def boom(e: Any, c: Any) -> Any:
        raise RuntimeError("password=secret の DB 接続に失敗")

    with caplog.at_level(logging.ERROR):
        r = http_handler(boom)(http_event(), CTX)
    assert r["statusCode"] == 500 and "secret" not in r["body"]
    assert json.loads(r["body"])["error"]["requestId"] == "req-123"
    assert "req-123" in caplog.text


def s3_event(*keys: str) -> dict[str, Any]:
    return {"Records": [{"eventName": "ObjectCreated:Put", "s3": {"bucket": {"name": "bkt"}, "object": {"key": k, "size": 10, "sequencer": "0A"}}} for k in keys]}


def test_s3_のキーをデコードする():
    assert decode_s3_key("uploads/%E6%97%A5%E6%9C%AC+file%2B1.txt") == "uploads/日本 file+1.txt"
    ref = s3_objects_from_event(s3_event("a+b.txt"))[0]
    assert (ref.bucket, ref.key, ref.size, ref.event_name) == ("bkt", "a b.txt", 10, "ObjectCreated:Put")
    assert s3_objects_from_event({"Event": "s3:TestEvent"}) == []


def test_s3_は全件を試して最後に投げる():
    seen: list[str] = []

    def fn(o: Any, c: Any) -> None:
        seen.append(o.key)
        if o.key == "bad":
            raise RuntimeError("x")

    with pytest.raises(RuntimeError, match="1 件"):
        s3_handler(fn)(s3_event("a", "bad", "c"), CTX)
    assert seen == ["a", "bad", "c"]


def test_スケジュールは予定時刻と残り時間を渡す():
    got: list[Any] = []
    scheduled_handler(lambda info, c: got.append(info))(
        {"time": "2026-11-28T00:00:00Z", "detail-type": "Scheduled Event", "resources": ["arn:aws:events:ap-northeast-1:123456789012:rule/nightly"]}, CTX,
    )
    assert got[0].scheduled_at.isoformat() == "2026-11-28T00:00:00+00:00"
    assert got[0].rule.endswith("rule/nightly") and got[0].remaining_ms() == 12_345


def sqs_event(*bodies: str) -> dict[str, Any]:
    return {"Records": [{"messageId": f"m{i}", "body": b, "attributes": {"ApproximateReceiveCount": "1"}} for i, b in enumerate(bodies)]}


def test_sqs_は失敗したレコードだけ返す():
    def fn(b: Any, r: Any, c: Any) -> None:
        if b["n"] == 2:
            raise RuntimeError("x")

    assert sqs_handler(fn)(sqs_event('{"n":1}', '{"n":2}', "not json", '{"n":4}'), CTX) == {"batchItemFailures": [{"itemIdentifier": "m1"}, {"itemIdentifier": "m2"}]}


def test_sqs_の_FIFO_は最初の失敗以降を返す():
    seen: list[int] = []

    def fn(b: Any, r: Any, c: Any) -> None:
        seen.append(b["n"])
        if b["n"] == 2:
            raise RuntimeError("x")

    assert sqs_handler(fn, fifo=True)(sqs_event('{"n":1}', '{"n":2}', '{"n":3}'), CTX) == {"batchItemFailures": [{"itemIdentifier": "m1"}, {"itemIdentifier": "m2"}]}
    assert seen == [1, 2]
