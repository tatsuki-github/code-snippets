"""使用例: items の CRUD ルーターを認証と組み合わせて載せる。

所有者 ID は認証済みの利用者から取る。ここでは fastapi_auth の get_principal を使う例を示す
（使わない場合は、401 を投げて所有者 ID を返す任意の依存を渡す）。
呼び出し例:
    GET    /api/v1/items?limit=20&status=active        → {"items": [...], "next_cursor": "..."}
    GET    /api/v1/items?cursor=<next_cursor>
    POST   /api/v1/items  {"name": "見積書テンプレート"}   → 201、Location と ETag
    PATCH  /api/v1/items/<id>  If-Match: "1"  {"status": "archived"}  → 200（版が古ければ 412）
    DELETE /api/v1/items/<id>  If-Match: "2"           → 204
"""
from contextlib import AsyncExitStack
from typing import Annotated, Any

from fastapi import Depends

from fastapi_app import Settings, create_app
from fastapi_auth import JWTVerifier, OIDCSettings, Principal, get_principal
from fastapi_crud_router import InMemoryItemRepository, create_items_router


def owner_id(principal: Annotated[Principal, Depends(get_principal)]) -> str:
    # テナントを分けるなら f"{principal.claims['tid']}:{principal.subject}" のように組み合わせる
    return principal.subject


async def resources(settings: Settings, stack: AsyncExitStack) -> dict[str, Any]:
    return {}


app = create_app(
    routers=[create_items_router(get_owner_id=owner_id, require_if_match=True)],
    resources=resources,
)
# 本番は ItemRepository を DB で実装して差し替える（Protocol に合わせるだけで、ルーターは変えない）
app.state.item_repository = InMemoryItemRepository()
app.state.jwt_verifier = JWTVerifier(OIDCSettings())  # 環境変数 OIDC_ISSUER / OIDC_AUDIENCE / OIDC_JWKS_URL から読む
