"""gcp_cloud_functions_handlers のテスト（ネットワークなし。Flask の request と CloudEvent を作って本体を直接呼ぶ）。"""
from __future__ import annotations

import base64
import datetime as dt
import logging
from typing import Any

import flask
import functions_framework
import pytest
from cloudevents.http import CloudEvent

from gcp_cloud_functions_handlers import (
    PUBSUB_PUBLISHED,
    STORAGE_FINALIZED,
    EventGuards,
    HttpError,
    InvalidEventError,
    PubSubMessage,
    StorageObject,
    _parse_time,
    decode_json_message,
    decode_pubsub_event,
    handle_json_request,
    handle_pubsub_event,
    handle_storage_finalized,
    http_entrypoint,
    parse_storage_event,
    pubsub_entrypoint,
    storage_entrypoint,
)

app = flask.Flask(__name__)
NOW = dt.datetime(2026, 11, 28, tzinfo=dt.timezone.utc)


def parse_user(body: Any) -> dict[str, str]:
    if not isinstance(body, dict) or "@" not in str(body.get("email", "")):
        raise ValueError("email が不正です")
    return {"email": body["email"]}


def create_user(u: dict[str, str]) -> dict[str, str]:
    if u["email"] == "dup@example.com":
        raise HttpError(409, "already_exists", "登録済みです")
    if u["email"] == "boom@example.com":
        raise RuntimeError("接続文字列 secret=xyz")
    return {"id": "u-" + u["email"].split("@")[0]}


def call(**kw: Any) -> tuple[Any, int, dict[str, str]]:
    with app.test_request_context("/", **kw):
        return handle_json_request(flask.request, parse_user, create_user, success_status=201)


def test_http_success_and_errors(caplog: pytest.LogCaptureFixture) -> None:
    assert call(method="POST", json={"email": "a@example.com"})[:2] == ({"id": "u-a"}, 201)
    body, status, headers = call(method="PUT", json={})
    assert status == 405 and headers["Allow"] == "POST"
    assert call(method="POST", data="x", content_type="text/plain")[1] == 415
    body, status, _ = call(method="POST", json={"email": "x"})
    assert status == 400 and body["error"] == {"code": "invalid_argument", "message": "email が不正です"}
    assert call(method="POST", data="{", content_type="application/json")[1] == 400
    assert call(method="POST", json={"email": "dup@example.com"})[:2] == ({"error": {"code": "already_exists", "message": "登録済みです"}}, 409)
    with caplog.at_level(logging.ERROR):
        body, status, _ = call(method="POST", json={"email": "boom@example.com"})
    assert status == 500 and "secret" not in str(body)
    assert call(method="OPTIONS")[1] == 204


def test_http_get_uses_query() -> None:
    with app.test_request_context("/?id=7", method="GET"):
        out = handle_json_request(flask.request, lambda q: q, lambda q: {"echo": q["id"]}, methods=("GET",))
    assert out[:2] == ({"echo": "7"}, 200)


def test_decorated_entrypoint_calls_body() -> None:
    @functions_framework.http
    def create_user_fn(request: flask.Request) -> Any:
        return handle_json_request(request, parse_user, create_user, success_status=201)

    assert functions_framework._function_registry.REGISTRY_MAP["create_user_fn"] == "http"
    with app.test_request_context("/", method="POST", json={"email": "b@example.com"}):
        assert create_user_fn(flask.request)[:2] == ({"id": "u-b"}, 201)


def pubsub_event(message: dict[str, Any], **attrs: Any) -> CloudEvent:
    return CloudEvent({"type": PUBSUB_PUBLISHED, "source": "//pubsub.googleapis.com/projects/p/topics/t", "id": "ev-1", "time": "2026-11-27T23:59:00.123456789Z", **attrs}, {"message": message, "subscription": "projects/p/subscriptions/s"})


def b64(s: str) -> str:
    return base64.b64encode(s.encode()).decode()


def test_decode_pubsub_event() -> None:
    m = decode_pubsub_event(pubsub_event({"messageId": "m1", "data": b64('{"a":"日本"}'), "attributes": {"k": "v"}, "orderingKey": "o"}))
    assert decode_json_message(m) == {"a": "日本"}
    assert (m.attributes, m.ordering_key, m.subscription) == ({"k": "v"}, "o", "projects/p/subscriptions/s")
    assert decode_pubsub_event(pubsub_event({"messageId": "m2"})).data == b""
    with pytest.raises(InvalidEventError):
        decode_pubsub_event(pubsub_event({"messageId": "m3", "data": "***"}))
    with pytest.raises(InvalidEventError):
        decode_pubsub_event(pubsub_event({}))
    with pytest.raises(InvalidEventError):
        decode_pubsub_event(pubsub_event({"messageId": "x"}, type="other"))
    with pytest.raises(InvalidEventError):
        decode_json_message(PubSubMessage("x", b"{", {}))


def test_pubsub_handler_skips_invalid_old_and_duplicate() -> None:
    seen: set[str] = set()

    def first_seen(event_id: str) -> bool:
        if event_id in seen:
            return False
        seen.add(event_id)
        return True

    g = EventGuards(first_seen=first_seen, now=lambda: NOW)
    handled: list[str] = []

    def handle(m: PubSubMessage) -> None:
        if m.message_id == "fail":
            raise RuntimeError("一時的")
        handled.append(m.message_id)

    assert handle_pubsub_event(pubsub_event({"messageId": "m1", "data": b64("x")}), handle, g) is True
    assert handle_pubsub_event(pubsub_event({"messageId": "m1", "data": b64("x")}), handle, g) is False  # 重複
    assert handle_pubsub_event(pubsub_event({"messageId": "old"}, id="ev-2", time="2026-11-27T00:00:00Z"), handle, g) is False
    assert handle_pubsub_event(pubsub_event({"messageId": "bad", "data": "%%"}, id="ev-3"), handle, g) is False
    with pytest.raises(RuntimeError):
        handle_pubsub_event(pubsub_event({"messageId": "fail"}, id="ev-4"), handle, g)
    assert handled == ["m1"]


def test_parse_time_variants() -> None:
    assert _parse_time("2026-11-27T23:59:00Z") == dt.datetime(2026, 11, 27, 23, 59, tzinfo=dt.timezone.utc)
    assert _parse_time("2026-11-27T23:59:00.1+09:00") == dt.datetime(2026, 11, 27, 23, 59, 0, 100000, tzinfo=dt.timezone(dt.timedelta(hours=9)))
    assert _parse_time("2026-11-27T23:59:00.123456789Z").microsecond == 123456
    assert _parse_time("yesterday") is None and _parse_time(None) is None


def gcs_event(data: dict[str, Any]) -> CloudEvent:
    return CloudEvent({"type": STORAGE_FINALIZED, "source": "//storage.googleapis.com/projects/_/buckets/b", "id": "g-1", "subject": f"objects/{data.get('name')}", "time": "2026-11-27T23:59:30Z"}, data)


def test_storage_finalized() -> None:
    assert parse_storage_event(gcs_event({"bucket": "b", "name": "in/a.csv", "size": "120", "generation": "17", "contentType": "text/csv"})) == StorageObject("b", "in/a.csv", 120, "17", "text/csv", None)
    got: list[str] = []
    g = EventGuards(now=lambda: NOW)
    h = lambda e: handle_storage_finalized(e, lambda o: got.append(o.name), prefix="in/", max_size_bytes=1000, guards=g)  # noqa: E731
    assert h(gcs_event({"bucket": "b", "name": "in/a.csv", "size": "10", "generation": "1"})) is True
    assert h(gcs_event({"bucket": "b", "name": "out/a.csv", "size": "10", "generation": "1"})) is False
    assert h(gcs_event({"bucket": "b", "name": "in/folder/", "size": "0", "generation": "1"})) is False
    assert h(gcs_event({"bucket": "b", "name": "in/big.csv", "size": "5000", "generation": "1"})) is False
    assert h(gcs_event({"bucket": "b", "name": "in/x.csv"})) is False
    assert h(gcs_event({"bucket": "b", "name": "in/y.csv", "size": "abc", "generation": "1"})) is False
    assert got == ["in/a.csv"]


def test_decorated_cloud_event_entrypoint() -> None:
    got: list[str] = []

    @functions_framework.cloud_event
    def on_upload(cloud_event: CloudEvent) -> None:
        handle_storage_finalized(cloud_event, lambda o: got.append(o.name), guards=EventGuards(now=lambda: NOW))

    assert functions_framework._function_registry.REGISTRY_MAP["on_upload"] == "cloudevent"
    on_upload(gcs_event({"bucket": "b", "name": "x.png", "size": "1", "generation": "1"}))
    assert got == ["x.png"]


def test_entrypoint_factories_register_by_name() -> None:
    create = http_entrypoint("create_user_v2", parse_user, create_user, success_status=201)
    got: list[str] = []
    on_msg = pubsub_entrypoint("on_msg_v2", lambda m: got.append(m.message_id), EventGuards(now=lambda: NOW))
    on_obj = storage_entrypoint("on_obj_v2", lambda o: got.append(o.name), prefix="in/", guards=EventGuards(now=lambda: NOW))
    reg = functions_framework._function_registry.REGISTRY_MAP
    assert (reg["create_user_v2"], reg["on_msg_v2"], reg["on_obj_v2"]) == ("http", "cloudevent", "cloudevent")
    assert create.__name__ == "create_user_v2"
    with app.test_request_context("/", method="POST", json={"email": "c@example.com"}):
        assert create(flask.request)[:2] == ({"id": "u-c"}, 201)
    on_msg(pubsub_event({"messageId": "m9"}))
    on_obj(gcs_event({"bucket": "b", "name": "in/z.csv", "size": "1", "generation": "1"}))
    on_obj(gcs_event({"bucket": "b", "name": "out/z.csv", "size": "1", "generation": "1"}))
    assert got == ["m9", "in/z.csv"]
