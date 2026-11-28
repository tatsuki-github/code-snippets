"""使用例: Entra ID のアクセストークンで API を守る（Supabase / Auth0 も雛形を替えるだけ）。

環境変数の例:
    ENTRA_TENANT_ID=<テナント ID>
    ENTRA_API_AUDIENCE=api://<API のアプリ登録のクライアント ID>
Entra 側: API のアプリ登録で「API の公開」にスコープ（例: orders.read / orders.write）とアプリ ロール（例: Admin）を作り、
マニフェストの requestedAccessTokenVersion を 2 にする（v2 の issuer にそろえる）。
クライアントは Authorization: Bearer <アクセストークン> を付けて呼ぶ。ID トークンではなくアクセストークンを送る。
"""
import os
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI

from fastapi_auth import JWTVerifier, OIDCSettings, Principal, get_principal, require_roles, require_scopes

settings = OIDCSettings.entra_id(os.environ["ENTRA_TENANT_ID"], os.environ["ENTRA_API_AUDIENCE"])
# settings = OIDCSettings.supabase(os.environ["SUPABASE_URL"])
# settings = OIDCSettings.auth0("your-tenant.jp.auth0.com", "https://api.example.com")
# settings = OIDCSettings()  # OIDC_ISSUER / OIDC_AUDIENCE / OIDC_JWKS_URL / OIDC_ALGORITHMS から読む


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.jwt_verifier = JWTVerifier(settings)  # JWKS のキャッシュを共有するため 1 つだけ作る
    yield


app = FastAPI(title="orders-api", lifespan=lifespan)


@app.get("/me")
def me(principal: Annotated[Principal, Depends(get_principal)]) -> dict[str, object]:
    # Entra では利用者の識別に oid と tid の組を使う
    return {"sub": principal.subject, "oid": principal.claims.get("oid"), "scopes": sorted(principal.scopes)}


@app.get("/orders", dependencies=[Depends(require_scopes("orders.read"))])
def list_orders() -> list[dict[str, str]]:
    return []


@app.post("/orders")
def create_order(principal: Annotated[Principal, Depends(require_scopes("orders.write"))]) -> dict[str, str]:
    return {"created_by": principal.subject}


@app.delete("/orders/{order_id}", dependencies=[Depends(require_roles("Admin"))])
def delete_order(order_id: str) -> None:
    return None
