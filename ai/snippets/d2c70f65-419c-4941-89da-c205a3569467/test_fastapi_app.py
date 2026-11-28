"""fastapi_app のテスト。TestClient（httpx）で lifespan・リクエスト ID・problem+json・CORS・設定の検証を確かめる（外部には接続しない）。"""
from __future__ import annotations

import logging
from contextlib import AsyncExitStack
from typing import Annotated, Any

import httpx
import pytest
from fastapi import APIRouter, Depends, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, ValidationError

from fastapi_app import PROBLEM_JSON, ProblemError, RequestIdLogFilter, Settings, create_app, get_http_client, request_id_var


class Body(BaseModel):
    name: str = Field(min_length=1)
    password: str


def make_router(log: list[str]) -> APIRouter:
    r = APIRouter(prefix="/things", tags=["things"])

    @r.get("/http")
    async def uses_http(client: Annotated[httpx.AsyncClient, Depends(get_http_client)]) -> dict[str, Any]:
        return {"timeout": client.timeout.read, "closed": client.is_closed}

    @r.post("")
    async def create(body: Body) -> dict[str, str]:
        return {"name": body.name}

    @r.get("/missing")
    async def missing() -> None:
        raise HTTPException(404, detail="見つからない")

    @r.get("/conflict")
    async def conflict() -> None:
        raise HTTPException(409, detail={"detail": "同名がある", "code": "duplicate"})

    @r.get("/problem")
    async def problem() -> None:
        raise ProblemError(402, "残高が足りない", type_="https://errors.example/insufficient-funds", balance=0)

    @r.get("/boom")
    async def boom() -> None:
        raise RuntimeError("秘密の内部情報")

    @r.get("/rid")
    async def rid() -> dict[str, str | None]:
        log.append(request_id_var.get() or "")
        return {"rid": request_id_var.get()}

    return r


@pytest.fixture()
def events() -> list[str]:
    return []


@pytest.fixture()
def client(events: list[str]):
    async def resources(settings: Settings, stack: AsyncExitStack) -> dict[str, Any]:
        events.append("open")
        stack.callback(lambda: events.append("close"))
        return {"db": "fake-pool"}

    settings = Settings(_env_file=None, name="テスト API", version="1.2.3", api_prefix="/api/v1",
                        cors_origins="https://app.example, http://localhost:3000", max_body_bytes=200)
    app = create_app(settings, routers=[make_router(events)], resources=resources)
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def test_lifespan_で資源を準備し後片付けする(events: list[str]):
    app = create_app(Settings(_env_file=None), resources=lambda s, st: _record(events, st))
    with TestClient(app) as c:
        assert events == ["open"]
        assert c.get("/healthz").json() == {"status": "ok", "version": "0.1.0"}
    assert events == ["open", "close"]


async def _record(events: list[str], stack: AsyncExitStack) -> dict[str, Any]:
    events.append("open")
    stack.callback(lambda: events.append("close"))
    return {}


def test_共有の_http_クライアントとルーターの接頭辞(client: TestClient):
    r = client.get("/api/v1/things/http")
    assert r.status_code == 200
    assert r.json() == {"timeout": 10.0, "closed": False}


def test_openapi_のタイトルと版(client: TestClient):
    doc = client.get("/openapi.json").json()
    assert doc["info"] == {"title": "テスト API", "version": "1.2.3"}
    assert "/healthz" not in doc["paths"]


def test_本番では_docs_を閉じる():
    app = create_app(Settings(_env_file=None, environment="production"))
    with TestClient(app) as c:
        assert c.get("/openapi.json").status_code == 404
        assert c.get("/docs").status_code == 404


def test_リクエスト_ID_を受け取るか作る(client: TestClient, events: list[str]):
    r = client.get("/api/v1/things/rid", headers={"X-Request-ID": "abc-123"})
    assert r.headers["x-request-id"] == "abc-123"
    assert r.json() == {"rid": "abc-123"}
    # 不正な形式（改行・長すぎ）は使わず、新たに作る
    r = client.get("/api/v1/things/rid", headers={"X-Request-ID": "x" * 200})
    assert len(r.headers["x-request-id"]) == 32
    assert r.json()["rid"] == r.headers["x-request-id"]


def test_HTTPException_は_problem_json(client: TestClient):
    r = client.get("/api/v1/things/missing", headers={"X-Request-ID": "rid-1"})
    assert r.status_code == 404
    assert r.headers["content-type"] == PROBLEM_JSON
    assert r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "detail": "見つからない",
                        "instance": "/api/v1/things/missing", "request_id": "rid-1"}
    r = client.get("/api/v1/things/conflict")
    assert r.status_code == 409 and r.json()["detail"] == "同名がある" and r.json()["code"] == "duplicate"


def test_存在しないパスとメソッドも_problem_json(client: TestClient):
    r = client.get("/nope")
    assert r.status_code == 404 and r.headers["content-type"] == PROBLEM_JSON
    assert "detail" not in r.json()  # title と同じなら省く
    r = client.delete("/healthz")
    assert r.status_code == 405 and r.headers["allow"] == "GET"


def test_ProblemError_は_type_と追加項目を返す(client: TestClient):
    r = client.get("/api/v1/things/problem")
    assert r.status_code == 402
    body = r.json()
    assert body["type"] == "https://errors.example/insufficient-funds" and body["balance"] == 0 and body["title"] == "Payment Required"


def test_検証エラーは入力値を返さない(client: TestClient):
    r = client.post("/api/v1/things", json={"name": "", "password": "hunter2"})
    assert r.status_code == 422
    body = r.json()
    assert body["title"] == "Unprocessable Content"
    assert body["errors"] == [{"loc": ["body", "name"], "msg": "String should have at least 1 character", "type": "string_too_short"}]
    assert "hunter2" not in r.text


def test_Content_Type_のない本文は_JSON_として読まない(client: TestClient):
    r = client.post("/api/v1/things", content=b'{"name":"a","password":"p"}', headers={"content-type": ""})
    assert r.status_code == 422


def test_本文サイズの上限で_413(client: TestClient):
    r = client.post("/api/v1/things", json={"name": "a" * 300, "password": "p"}, headers={"X-Request-ID": "rid-413"})
    assert r.status_code == 413
    assert r.headers["content-type"] == PROBLEM_JSON and r.json()["request_id"] == "rid-413"
    # Content-Length のない chunked の本文も読みながら数えて止める
    chunks = iter([b'{"name": "', b"a" * 150, b"a" * 150, b'", "password": "p"}'])
    r = client.post("/api/v1/things", content=chunks, headers={"content-type": "application/json"})
    assert r.status_code == 413 and r.headers["content-type"] == PROBLEM_JSON
    # 上限ちょうどは通る
    body = b'{"name": "' + b"a" * (200 - 29) + b'", "password": "p"}'
    assert len(body) == 200
    r = client.post("/api/v1/things", content=body, headers={"content-type": "application/json"})
    assert r.status_code == 200


def test_想定外の例外は中身を出さずに_500(client: TestClient, caplog: pytest.LogCaptureFixture):
    with caplog.at_level(logging.ERROR, logger="fastapi_app"):
        r = client.get("/api/v1/things/boom", headers={"X-Request-ID": "rid-500"})
    assert r.status_code == 500
    assert r.headers["content-type"] == PROBLEM_JSON and r.headers["x-request-id"] == "rid-500"
    assert "秘密" not in r.text and r.json()["request_id"] == "rid-500"
    assert any("rid-500" in rec.getMessage() for rec in caplog.records)


def test_CORS_は許可したオリジンだけ(client: TestClient):
    pre = {"Origin": "https://app.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}
    r = client.options("/api/v1/things", headers=pre)
    assert r.status_code == 200 and r.headers["access-control-allow-origin"] == "https://app.example"
    r = client.options("/api/v1/things", headers={**pre, "Origin": "https://evil.example"})
    assert r.status_code == 400 and "access-control-allow-origin" not in r.headers
    r = client.get("/api/v1/things/missing", headers={"Origin": "http://localhost:3000"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"  # エラー応答にも付く


def test_設定は環境変数から読み_秘密を伏せる(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("APP_NAME", "env-api")
    monkeypatch.setenv("APP_CORS_ORIGINS", "https://a.example/,https://b.example")
    monkeypatch.setenv("APP_DATABASE_URL", "postgresql://user:pw@db/app")
    s = Settings(_env_file=None)
    assert s.name == "env-api" and s.cors_origins == ["https://a.example", "https://b.example"]
    assert s.database_url is not None and s.database_url.get_secret_value().endswith("/app")
    assert "pw@" not in repr(s) and "pw@" not in str(s.model_dump())


@pytest.mark.parametrize("kwargs", [
    {"environment": "production", "cors_origins": "*"},
    {"cors_origins": "*", "cors_allow_credentials": True},
    {"cors_origins": "https://a.example/path"},
    {"api_prefix": "api"},
    {"http_timeout_seconds": 0},
])
def test_設定の誤りは起動時に止める(kwargs: dict[str, Any]):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **kwargs)


def test_ログに_request_id_を足す():
    rec = logging.LogRecord("x", logging.INFO, __file__, 1, "msg", None, None)
    token = request_id_var.set("rid-log")
    try:
        assert RequestIdLogFilter().filter(rec) and getattr(rec, "request_id") == "rid-log"
    finally:
        request_id_var.reset(token)
