"""使用例: main.py でアプリを組み立てる。

起動: uvicorn main:app --host 0.0.0.0 --port 8000（本番は --proxy-headers --forwarded-allow-ips で手前のプロキシを指定）
.env の例（コミットしない）:
    APP_NAME=orders-api
    APP_VERSION=1.4.0
    APP_ENVIRONMENT=production
    APP_API_PREFIX=/api/v1
    APP_CORS_ORIGINS=https://app.example.com,https://admin.example.com
    APP_DATABASE_URL=postgresql://...（秘密。App Service ならアプリ設定・Key Vault 参照から渡す）
"""
from __future__ import annotations

import logging
from contextlib import AsyncExitStack
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, Request

from fastapi_app import ProblemError, RequestIdLogFilter, Settings, create_app, get_http_client

# ログに request_id を出す（uvicorn のアクセスログとも並べて追える）
handler = logging.StreamHandler()
handler.addFilter(RequestIdLogFilter())
handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s"))
logging.basicConfig(level=logging.INFO, handlers=[handler])


async def resources(settings: Settings, stack: AsyncExitStack) -> dict[str, Any]:
    """DB プールなどを準備して request.state に載せる。後片付けは stack に登録する（逆順で呼ばれる）。"""
    # 例: SQLAlchemy の非同期エンジン
    # engine = create_async_engine(settings.database_url.get_secret_value(), pool_pre_ping=True)
    # stack.push_async_callback(engine.dispose)
    # return {"engine": engine}
    return {}


orders = APIRouter(prefix="/orders", tags=["orders"])


@orders.get("/{order_id}/shipping")
async def shipping_status(order_id: str, request: Request,
                          http: Annotated[httpx.AsyncClient, Depends(get_http_client)]) -> dict[str, Any]:
    # 共有クライアントで外部 API を呼ぶ（タイムアウトは APP_HTTP_TIMEOUT_SECONDS）。リクエスト ID を引き継ぐ。
    try:
        res = await http.get(f"https://carrier.example.com/v1/shipments/{order_id}",
                             headers={"x-request-id": request.state.request_id})
    except httpx.TimeoutException:
        raise ProblemError(504, "配送業者の API が応答しない", type_="https://errors.example.com/upstream-timeout")
    if res.status_code == 404:
        raise ProblemError(404, "配送情報が見つからない")
    res.raise_for_status()
    return res.json()


app = create_app(routers=[orders], resources=resources)
# 他のスニペットと組み合わせる場合:
#   from fastapi_crud_router import create_items_router, InMemoryItemRepository
#   from fastapi_auth import JWTVerifier, OIDCSettings, get_principal
#   app = create_app(routers=[orders, create_items_router(get_owner_id=owner_from_principal)], resources=resources)
