"""fastapi_auth のテスト。cryptography で RSA / EC 鍵を作って署名し、JWKS の取得は差し替える（ネットワークに出ない）。

JWKS は PyJWKClient が使う urllib の opener だけを偽物にし、キャッシュ・kid の取り直し・cooldown は本物の動きで確かめる。
"""
from __future__ import annotations

import io
import json
import time
import urllib.error
import urllib.request
from typing import Annotated, Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from fastapi_auth import (
    OIDCSettings, Principal, JWTVerifier, get_optional_principal, get_principal, require_roles, require_scopes,
)

ISS = "https://login.example.com/tenant-1/v2.0"
AUD = "api://orders"


def make_rsa(kid: str) -> tuple[Any, dict[str, Any]]:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key(), as_dict=True)
    return key, {**jwk, "kid": kid, "use": "sig", "alg": "RS256"}


class FakeIdP:
    """JWKS のエンドポイントの偽物。urllib.request.build_opener を差し替えて、取得の回数と URL を記録する。"""

    def __init__(self) -> None:
        self.keys: list[dict[str, Any]] = []
        self.urls: list[str] = []
        self.fail = False

    def build_opener(self, *handlers: Any) -> Any:
        idp = self

        class Opener:
            def open(self, req: urllib.request.Request, timeout: float | None = None) -> io.BytesIO:
                idp.urls.append(req.full_url)
                if idp.fail:
                    raise urllib.error.URLError("接続できない（テスト）")
                return io.BytesIO(json.dumps({"keys": idp.keys}).encode())

        return Opener()

    @property
    def calls(self) -> int:
        return len(self.urls)


@pytest.fixture(autouse=True)
def idp(monkeypatch: pytest.MonkeyPatch) -> FakeIdP:
    fake = FakeIdP()
    monkeypatch.setattr(jwt.jwks_client.urllib.request, "build_opener", fake.build_opener)
    return fake


def jwk_client_for(keys: list[dict[str, Any]], *, idp: FakeIdP, **kwargs: Any) -> jwt.PyJWKClient:
    idp.keys = keys
    return jwt.PyJWKClient("https://login.example.com/tenant-1/discovery/v2.0/keys", **kwargs)


@pytest.fixture(scope="module")
def rsa_key() -> tuple[Any, dict[str, Any]]:
    return make_rsa("k1")


@pytest.fixture()
def settings() -> OIDCSettings:
    return OIDCSettings(issuer=ISS, audience=AUD, jwks_url="https://login.example.com/keys",
                        scope_claims=["scp"], role_claims=["roles"], jwks_refresh_cooldown_seconds=0)


@pytest.fixture()
def client(settings: OIDCSettings, idp: FakeIdP, rsa_key: tuple[Any, dict[str, Any]]) -> TestClient:
    idp.keys = [rsa_key[1]]
    app = FastAPI()
    app.state.jwt_verifier = JWTVerifier(settings)  # 本物の PyJWKClient（設定の jwks_url・cooldown 0）

    @app.get("/me")
    def me(p: Annotated[Principal, Depends(get_principal)]) -> dict[str, Any]:
        return {"sub": p.subject, "scopes": sorted(p.scopes), "roles": sorted(p.roles)}

    @app.get("/maybe")
    def maybe(p: Annotated[Principal | None, Depends(get_optional_principal)]) -> dict[str, Any]:
        return {"sub": p.subject if p else None}

    @app.post("/orders", dependencies=[Depends(require_scopes("orders.write"))])
    def write() -> dict[str, bool]:
        return {"ok": True}

    @app.delete("/orders", dependencies=[Depends(require_roles("Admin", "Owner"))])
    def admin() -> dict[str, bool]:
        return {"ok": True}

    return TestClient(app)


def token(key: Any, kid: str = "k1", alg: str = "RS256", **overrides: Any) -> str:
    now = int(time.time())
    claims: dict[str, Any] = {"iss": ISS, "aud": AUD, "sub": "user-1", "iat": now, "exp": now + 600,
                              "scp": "orders.read orders.write", "roles": ["Owner"]}
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm=alg, headers={"kid": kid} if kid else None)


def bearer(t: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {t}"}


def test_正しいトークンで_Principal(client: TestClient, rsa_key: Any):
    r = client.get("/me", headers=bearer(token(rsa_key[0])))
    assert r.status_code == 200
    assert r.json() == {"sub": "user-1", "scopes": ["orders.read", "orders.write"], "roles": ["Owner"]}


def test_JWKS_はキャッシュする(client: TestClient, rsa_key: Any, idp: FakeIdP):
    for _ in range(3):
        assert client.get("/me", headers=bearer(token(rsa_key[0]))).status_code == 200
    assert idp.urls == ["https://login.example.com/keys"]


def test_トークンなしは_401_と_WWW_Authenticate(client: TestClient):
    r = client.get("/me")
    assert r.status_code == 401
    assert r.headers["www-authenticate"] == 'Bearer realm="api"'
    r = client.get("/me", headers={"Authorization": "Basic dXNlcjpwYXNz"})
    assert r.status_code == 401 and 'error="invalid_request"' in r.headers["www-authenticate"]


@pytest.mark.parametrize(("overrides", "description"), [
    ({"exp": int(time.time()) - 3600}, "token expired"),
    ({"aud": "api://other"}, "invalid audience"),
    ({"iss": "https://evil.example.com/"}, "invalid issuer"),
    ({"exp": None}, "missing claim exp"),
    ({"sub": None}, "missing claim sub"),
    ({"nbf": int(time.time()) + 3600}, "token not yet valid"),
])
def test_クレームの不正は_401_invalid_token(client: TestClient, rsa_key: Any, overrides: dict[str, Any], description: str):
    r = client.get("/me", headers=bearer(token(rsa_key[0], **overrides)))
    assert r.status_code == 401
    assert r.headers["www-authenticate"] == f'Bearer realm="api", error="invalid_token", error_description="{description}"'


def test_leeway_の範囲の期限切れは通す(client: TestClient, rsa_key: Any):
    assert client.get("/me", headers=bearer(token(rsa_key[0], exp=int(time.time()) - 10))).status_code == 200


def test_他の鍵で署名したトークンは_401(client: TestClient):
    other, _ = make_rsa("k1")  # 同じ kid の偽の鍵
    r = client.get("/me", headers=bearer(token(other)))
    assert r.status_code == 401 and "invalid signature" in r.headers["www-authenticate"]


def test_アルゴリズムのすり替えを拒否(client: TestClient, rsa_key: Any):
    # 公開鍵を HS256 の共有秘密として使う古典的な攻撃と、alg=none
    pem = rsa_key[1]["n"].encode()
    hs = jwt.encode({"iss": ISS, "aud": AUD, "sub": "x", "exp": int(time.time()) + 60, "iat": int(time.time())},
                    pem, algorithm="HS256", headers={"kid": "k1"})
    none = jwt.encode({"iss": ISS, "aud": AUD, "sub": "x"}, None, algorithm="none", headers={"kid": "k1"})
    for t in (hs, none):
        r = client.get("/me", headers=bearer(t))
        assert r.status_code == 401 and "unsupported algorithm" in r.headers["www-authenticate"]


def test_形式の不正と_kid_なし(client: TestClient, rsa_key: Any):
    r = client.get("/me", headers=bearer("not-a-jwt"))
    assert r.status_code == 401 and "malformed token" in r.headers["www-authenticate"]
    r = client.get("/me", headers=bearer(token(rsa_key[0], kid="")))
    assert r.status_code == 401 and "missing kid" in r.headers["www-authenticate"]


def test_未知の_kid_は取り直してから判断する(client: TestClient, rsa_key: Any, idp: FakeIdP):
    new_key, new_jwk = make_rsa("k2")
    assert client.get("/me", headers=bearer(token(rsa_key[0]))).status_code == 200
    # IdP が鍵をローテーションした（k2 を追加）
    idp.keys.append(new_jwk)
    assert client.get("/me", headers=bearer(token(new_key, kid="k2"))).status_code == 200
    assert idp.calls == 2
    r = client.get("/me", headers=bearer(token(new_key, kid="unknown")))
    assert r.status_code == 401 and "signing key not found" in r.headers["www-authenticate"]


def test_取り直しの_cooldown_中は_JWKS_を叩かない(settings: OIDCSettings, rsa_key: Any, idp: FakeIdP):
    verifier = JWTVerifier(settings.model_copy(update={"jwks_refresh_cooldown_seconds": 60}))
    idp.keys = [rsa_key[1]]
    verifier.verify(token(rsa_key[0]))
    for i in range(5):
        with pytest.raises(Exception, match="署名鍵が見つからない"):
            verifier.verify(token(rsa_key[0], kid=f"bogus-{i}"))
    assert idp.calls == 1


def test_JWKS_が取れないときは_503(client: TestClient, rsa_key: Any, idp: FakeIdP):
    idp.fail = True
    r = client.get("/me", headers=bearer(token(rsa_key[0])))
    assert r.status_code == 503 and r.headers["retry-after"] == "30"
    assert "www-authenticate" not in r.headers


def test_スコープ不足は_403_insufficient_scope(client: TestClient, rsa_key: Any):
    assert client.post("/orders", headers=bearer(token(rsa_key[0]))).status_code == 200
    r = client.post("/orders", headers=bearer(token(rsa_key[0], scp="orders.read")))
    assert r.status_code == 403
    assert r.headers["www-authenticate"] == 'Bearer realm="api", error="insufficient_scope", scope="orders.write"'
    assert client.post("/orders").status_code == 401  # 未認証は 403 ではなく 401


def test_ロールはどれか_1_つ(client: TestClient, rsa_key: Any):
    assert client.delete("/orders", headers=bearer(token(rsa_key[0], roles=["Admin"]))).status_code == 200
    assert client.delete("/orders", headers=bearer(token(rsa_key[0], roles=["Reader"]))).status_code == 403
    assert client.delete("/orders", headers=bearer(token(rsa_key[0], roles=None))).status_code == 403


def test_任意の認証(client: TestClient, rsa_key: Any):
    assert client.get("/maybe").json() == {"sub": None}
    assert client.get("/maybe", headers=bearer(token(rsa_key[0]))).json() == {"sub": "user-1"}
    assert client.get("/maybe", headers=bearer("broken")).status_code == 401  # 不正なトークンは匿名にしない


def test_ES256_と入れ子のロール_Supabase_形式(rsa_key: Any, idp: FakeIdP):
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = {**jwt.algorithms.ECAlgorithm.to_jwk(key.public_key(), as_dict=True), "kid": "ec1", "alg": "ES256"}
    s = OIDCSettings.supabase("https://abcd.supabase.co/")
    assert s.issuer == "https://abcd.supabase.co/auth/v1" and s.jwks_url.endswith("/auth/v1/.well-known/jwks.json")
    verifier = JWTVerifier(s, jwk_client=jwk_client_for([jwk, rsa_key[1]], idp=idp))
    now = int(time.time())
    t = jwt.encode({"iss": s.issuer, "aud": "authenticated", "sub": "u-9", "iat": now, "exp": now + 60, "role": "authenticated",
                    "app_metadata": {"roles": ["editor"]}}, key, algorithm="ES256", headers={"kid": "ec1"})
    p = verifier.verify(t)
    assert p.subject == "u-9" and p.roles == {"editor"} and p.scopes == frozenset()
    # EC の kid に RS256 を名乗るトークン（鍵の種類の不一致）は拒否
    bad = jwt.encode({"iss": s.issuer, "aud": "authenticated", "sub": "u", "iat": now, "exp": now + 60}, rsa_key[0],
                     algorithm="RS256", headers={"kid": "ec1"})
    with pytest.raises(Exception, match="トークンを検証できない|署名が一致しない"):
        verifier.verify(bad)


def test_IdP_の雛形():
    e = OIDCSettings.entra_id("tenant-1", "api://orders")
    assert e.issuer == "https://login.microsoftonline.com/tenant-1/v2.0"
    assert e.jwks_url == "https://login.microsoftonline.com/tenant-1/discovery/v2.0/keys" and e.audience == ["api://orders"]
    a = OIDCSettings.auth0("example.jp.auth0.com", "https://api.example.com")
    assert a.issuer == "https://example.jp.auth0.com/" and a.scope_claims == ["scope", "permissions"]


def test_Auth0_の_permissions_と名前空間つきクレーム(rsa_key: Any, idp: FakeIdP):
    s = OIDCSettings.auth0("example.jp.auth0.com", AUD, role_claims=["https://example.com/roles"])
    verifier = JWTVerifier(s, jwk_client=jwk_client_for([rsa_key[1]], idp=idp))
    p = verifier.verify(token(rsa_key[0], iss=s.issuer, scp=None, scope="read:orders", permissions=["write:orders"],
                              roles=None, **{"https://example.com/roles": ["admin"]}))
    assert p.scopes == {"read:orders", "write:orders"} and p.roles == {"admin"}


def test_設定は環境変数から読み_危険な値を拒否(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("OIDC_ISSUER", ISS)
    monkeypatch.setenv("OIDC_AUDIENCE", "api://a, api://b")
    monkeypatch.setenv("OIDC_JWKS_URL", "https://login.example.com/keys")
    monkeypatch.setenv("OIDC_ALGORITHMS", "RS256,ES256")
    s = OIDCSettings()
    assert s.audience == ["api://a", "api://b"] and s.algorithms == ["RS256", "ES256"]
    for bad in ({"algorithms": "HS256"}, {"algorithms": "none"}, {"jwks_url": "http://login.example.com/keys"},
                {"jwks_url": "file:///etc/passwd"}, {"audience": ""}, {"realm": 'a"b'}):
        with pytest.raises(ValidationError):
            OIDCSettings(**bad)
    assert OIDCSettings(jwks_url="http://localhost:9000/keys").jwks_url.startswith("http://localhost")


def test_verifier_未設定は分かる例外():
    app = FastAPI()

    @app.get("/x")
    def x(p: Annotated[Principal, Depends(get_principal)]) -> str:
        return p.subject

    with pytest.raises(RuntimeError, match="jwt_verifier"):
        TestClient(app).get("/x", headers=bearer("t"))
