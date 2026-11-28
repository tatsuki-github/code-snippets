"""FastAPI アプリの土台（create_app ファクトリー）。FastAPI 0.165 / Pydantic 2 / pydantic-settings 2 向け。

- 設定: Settings（pydantic-settings）。環境変数（接頭辞 APP_）と .env から読み、秘密は SecretStr で持つ（repr やログに出ない）。
  CORS の許可オリジンは APP_CORS_ORIGINS=https://a.example,https://b.example のカンマ区切り。本番で "*" は拒否する。
- lifespan: 起動時に共有の httpx.AsyncClient（タイムアウトつき）を作り、resources フックで DB プールなどを足す。
  後片付けは AsyncExitStack で逆順に行う。値は lifespan の state として request.state から取れる（get_http_client など）。
- リクエスト ID: X-Request-ID を受け取る（形式が安全なときだけ）か新たに作り、応答ヘッダー・エラー本文・ログ（RequestIdLogFilter）に載せる。
- エラー: HTTPException・検証エラー（422）・想定外の例外（500）をすべて application/problem+json（RFC 9457）で返す。
  500 は中身（例外メッセージ・スタック）を返さず、ログにだけ残す。検証エラーは入力値（input）を返さない（パスワード等の反射を防ぐ）。
- 本文サイズの上限: BodySizeLimitMiddleware（Content-Length で先に断り、chunked は読みながら数える）。超えると 413 の problem+json。
  FastAPI 0.165 の max_body_size 引数も同じことをするが、例外ハンドラーより外側で text/plain の 413 を返すため、ここでは使わない。
- その他: /healthz（スキーマ外）、ルーターの登録（api_prefix）、OpenAPI のタイトルと版、本番では /docs と /openapi.json を閉じる。

注意: FastAPI 0.165 はネイティブの OpenTelemetry 計装（telemetry 引数）を持ち、既定でグローバルのプロバイダーに送る。
SDK を設定しなければ何も出ないが、ログの送り先を設定した場合は例外メッセージも送られる点に注意する。
"""
from __future__ import annotations

import logging
import re
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence
from contextlib import AsyncExitStack, asynccontextmanager
from contextvars import ContextVar
from functools import lru_cache
from http import HTTPStatus
from typing import Annotated, Any, Literal

import httpx
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

PROBLEM_JSON = "application/problem+json"
REQUEST_ID_HEADER = "x-request-id"
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
_ORIGIN_RE = re.compile(r"^https?://[A-Za-z0-9.-]+(:\d{1,5})?$")

#: 現在のリクエスト ID（ログ用）。リクエストの外では None。
request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)


# --- 設定 ---------------------------------------------------------------------------------------


class Settings(BaseSettings):
    """アプリの設定。環境変数 APP_<名前>（大文字小文字は区別しない）と .env から読む。"""

    model_config = SettingsConfigDict(env_prefix="APP_", env_file=".env", env_file_encoding="utf-8", extra="ignore")

    name: str = "api"
    version: str = "0.1.0"
    environment: Literal["development", "staging", "production"] = "development"
    #: ルーターをまとめて載せる接頭辞（例: /api/v1）。空なら直下。
    api_prefix: str = ""
    #: CORS の許可オリジン（カンマ区切り）。空なら CORS ヘッダーを出さない（同一オリジンのみ）。
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)
    cors_allow_credentials: bool = False
    #: 例: postgresql+asyncpg://...。SecretStr なので str() や repr では伏せ字になる。使うときは get_secret_value()。
    database_url: SecretStr | None = None
    #: 外部 API の呼び出しに使う共有クライアントのタイムアウト（秒）
    http_timeout_seconds: float = Field(10.0, gt=0, le=120)
    #: リクエスト本文の上限（バイト）。超えると 413。
    max_body_bytes: int = Field(1_048_576, ge=1)
    #: 手前のプロキシ・クライアントが付けた X-Request-ID を使うか（形式が安全なときだけ）
    trust_request_id_header: bool = True

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v: Any) -> Any:
        if isinstance(v, str):
            return [s.strip() for s in v.split(",") if s.strip()]
        return v

    @field_validator("cors_origins")
    @classmethod
    def _check_origins(cls, v: list[str]) -> list[str]:
        out: list[str] = []
        for origin in v:
            origin = origin.rstrip("/")
            if origin != "*" and not _ORIGIN_RE.match(origin):
                raise ValueError(f"オリジンの形式が不正（scheme://host[:port] で、パスは付けない）: {origin}")
            out.append(origin)
        return out

    @field_validator("api_prefix")
    @classmethod
    def _check_prefix(cls, v: str) -> str:
        v = v.rstrip("/")
        if v and not re.match(r"^(/[A-Za-z0-9._-]+)+$", v):
            raise ValueError("api_prefix は /api/v1 のように / で始める")
        return v

    @model_validator(mode="after")
    def _check_production(self) -> Settings:
        if "*" in self.cors_origins:
            if self.environment == "production":
                raise ValueError("本番で CORS の許可オリジンに * は使えない")
            if self.cors_allow_credentials:
                raise ValueError("cors_origins が * のときは cors_allow_credentials を有効にできない")
        return self

    @property
    def docs_enabled(self) -> bool:
        return self.environment != "production"


@lru_cache
def get_settings() -> Settings:
    """環境変数から 1 度だけ読む。テストでは create_app(Settings(...)) で直接渡す。"""
    return Settings()


# --- リクエスト ID ------------------------------------------------------------------------------


class RequestIdMiddleware:
    """X-Request-ID を受け取るか作り、request.state.request_id・contextvar・応答ヘッダーに載せる（純粋な ASGI ミドルウェア）。

    BaseHTTPMiddleware と違い、ストリーミング応答やバックグラウンドタスクを妨げない。
    """

    def __init__(self, app: ASGIApp, *, header_name: str = REQUEST_ID_HEADER, trust_incoming: bool = True) -> None:
        self.app = app
        self.header_name = header_name.lower()
        self.trust_incoming = trust_incoming

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming = Headers(scope=scope).get(self.header_name)
        rid = incoming if self.trust_incoming and incoming and _REQUEST_ID_RE.match(incoming) else uuid.uuid4().hex
        # scope["state"] は外側（500 のハンドラー）とも共有される
        scope.setdefault("state", {})["request_id"] = rid

        async def send_with_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)[self.header_name] = rid
            await send(message)

        token = request_id_var.set(rid)
        try:
            await self.app(scope, receive, send_with_id)
        finally:
            request_id_var.reset(token)


class BodySizeLimitMiddleware:
    """リクエスト本文の大きさを制限する。Content-Length が上限を超えればすぐ 413、なければ読みながら数えて超えた時点で 413。"""

    def __init__(self, app: ASGIApp, *, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        length = Headers(scope=scope).get("content-length")
        if length is not None and length.isdigit() and int(length) > self.max_bytes:
            response = problem_response(Request(scope), 413, detail=f"本文が大きすぎる（上限 {self.max_bytes} バイト）")
            await response(scope, receive, send)
            return
        total = 0

        async def limited_receive() -> Message:
            nonlocal total
            message = await receive()
            if message["type"] == "http.request":
                total += len(message.get("body", b""))
                if total > self.max_bytes:
                    # 本文の読み取り中に投げると、内側の例外ハンドラーが problem+json にする
                    raise HTTPException(413, detail=f"本文が大きすぎる（上限 {self.max_bytes} バイト）")
            return message

        await self.app(scope, limited_receive, send)


class RequestIdLogFilter(logging.Filter):
    """ログレコードに request_id 属性を足す。書式に %(request_id)s を入れて使う。"""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get() or "-"
        return True


# --- problem+json -------------------------------------------------------------------------------


class ProblemError(Exception):
    """業務上のエラーを problem+json で返すための例外。type には問題の種類を表す URI（なければ about:blank）。"""

    def __init__(self, status: int, detail: str | None = None, *, title: str | None = None, type_: str = "about:blank",
                 headers: dict[str, str] | None = None, **extra: Any) -> None:
        super().__init__(detail or title or str(status))
        self.status = status
        self.detail = detail
        self.title = title
        self.type = type_
        self.headers = headers
        self.extra = extra


def problem_response(request: Request, status: int, *, detail: str | None = None, title: str | None = None,
                     type_: str = "about:blank", headers: dict[str, str] | None = None, **extra: Any) -> Response:
    """RFC 9457 の本文を作る。instance はパス、request_id は追加の項目。"""
    phrase = _phrase(status)
    rid = getattr(request.state, "request_id", None)
    merged = dict(headers or {})
    if rid:
        merged[REQUEST_ID_HEADER] = rid
    if status < 200 or status in (204, 304):
        return Response(status_code=status, headers=merged)
    body: dict[str, Any] = {"type": type_, "title": title or phrase, "status": status}
    if detail and detail != body["title"]:
        body["detail"] = detail
    body["instance"] = request.url.path
    if rid:
        body["request_id"] = rid
    body.update({k: v for k, v in extra.items() if k not in body})
    return JSONResponse(jsonable_encoder(body), status_code=status, media_type=PROBLEM_JSON, headers=merged)


def _phrase(status: int) -> str:
    try:
        return HTTPStatus(status).phrase
    except ValueError:
        return "Error"


async def _http_exception_handler(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, StarletteHTTPException)
    detail = exc.detail
    extra: dict[str, Any] = {}
    if isinstance(detail, dict):  # HTTPException(409, detail={"detail": "...", "code": "duplicate"}) の形も受ける
        extra = {k: v for k, v in detail.items() if k != "detail"}
        detail = detail.get("detail")
    elif detail is not None and not isinstance(detail, str):
        extra = {"errors": detail}
        detail = None
    return problem_response(request, exc.status_code, detail=detail, headers=dict(exc.headers or {}), **extra)


async def _problem_error_handler(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, ProblemError)
    return problem_response(request, exc.status, detail=exc.detail, title=exc.title, type_=exc.type, headers=exc.headers, **exc.extra)


async def _validation_exception_handler(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, RequestValidationError)
    # input（送られた値）と ctx・url は返さない。loc は ["body", "name"] のような配列。
    errors = [{"loc": list(e.get("loc", ())), "msg": e.get("msg", ""), "type": e.get("type", "")} for e in exc.errors()]
    return problem_response(request, 422, detail="入力内容に誤りがある", type_="about:blank", errors=errors)


async def _unhandled_exception_handler(request: Request, exc: Exception) -> Response:
    # ServerErrorMiddleware（最外層）から呼ばれる。中身はログにだけ出す。
    logger.exception("想定外の例外 request_id=%s path=%s", getattr(request.state, "request_id", None), request.url.path)
    return problem_response(request, 500, detail="サーバー内部でエラーが発生した")


# --- lifespan と依存 ----------------------------------------------------------------------------

#: 追加の資源を準備するフック。stack に後片付けを登録し、request.state に載せる値を返す。
ResourceFactory = Callable[[Settings, AsyncExitStack], Awaitable[dict[str, Any]]]


def get_http_client(request: Request) -> httpx.AsyncClient:
    """lifespan で作った共有の httpx.AsyncClient。Depends(get_http_client) で受け取る。"""
    client = getattr(request.state, "http", None)
    if client is None:
        raise RuntimeError("http クライアントが未準備（TestClient は with 文で使い、lifespan を走らせる）")
    return client


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def create_app(settings: Settings | None = None, *, routers: Sequence[APIRouter] = (),
               resources: ResourceFactory | None = None) -> FastAPI:
    """アプリを組み立てる。uvicorn からは `uvicorn myapp.main:app` か `--factory myapp.main:create_app`。"""
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[dict[str, Any]]:
        async with AsyncExitStack() as stack:
            http = await stack.enter_async_context(
                httpx.AsyncClient(timeout=httpx.Timeout(settings.http_timeout_seconds), follow_redirects=False)
            )
            state: dict[str, Any] = {"http": http}
            if resources is not None:
                state.update(await resources(settings, stack))
            logger.info("起動: %s %s (%s)", settings.name, settings.version, settings.environment)
            yield state
            logger.info("停止: 資源を片付ける")

    app = FastAPI(
        title=settings.name,
        version=settings.version,
        lifespan=lifespan,
        docs_url="/docs" if settings.docs_enabled else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.docs_enabled else None,
    )
    app.state.settings = settings

    app.add_exception_handler(StarletteHTTPException, _http_exception_handler)
    app.add_exception_handler(ProblemError, _problem_error_handler)
    app.add_exception_handler(RequestValidationError, _validation_exception_handler)
    app.add_exception_handler(Exception, _unhandled_exception_handler)

    # add_middleware は後に足したものが外側。CORS を外側にして、エラー応答にも CORS ヘッダーが付くようにする。
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.max_body_bytes)
    app.add_middleware(RequestIdMiddleware, trust_incoming=settings.trust_request_id_header)
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=settings.cors_allow_credentials,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type", "If-Match", REQUEST_ID_HEADER],
            expose_headers=[REQUEST_ID_HEADER, "ETag", "Location"],
            max_age=600,
        )

    @app.get("/healthz", include_in_schema=False)
    async def healthz() -> dict[str, str]:
        return {"status": "ok", "version": settings.version}

    for router in routers:
        app.include_router(router, prefix=settings.api_prefix)
    return app
