"""FastAPI の Bearer JWT 検証（PyJWT の PyJWKClient・OIDC 共通：Entra ID / Supabase / Auth0 など）。

- JWKS（公開鍵の一覧）は PyJWKClient が取得してキャッシュする（既定 5 分）。未知の kid が来たときは 1 度だけ取り直す
  （鍵のローテーション対応。cooldown の間は取り直さないので、偽の kid を大量に送られても JWKS を叩き続けない）。
- 検証: 署名（許可した非対称アルゴリズムのみ。HS256 や none は設定で拒否）、iss・aud・exp・nbf・iat、必須クレーム。
  exp などの時刻は leeway（既定 30 秒）だけ時計のずれを許す。
- 依存: get_principal（必須）/ get_optional_principal（任意）/ require_scopes（すべて必要）/ require_roles（どれか 1 つ）。
  未認証・トークン不正は 401 と WWW-Authenticate: Bearer（RFC 6750。不正なら error="invalid_token"）、
  権限不足は 403 と error="insufficient_scope"、JWKS が取れないときは 503（認証の失敗と区別する）。
- 設定: OIDCSettings（pydantic-settings。環境変数 OIDC_ISSUER / OIDC_AUDIENCE / OIDC_JWKS_URL など）か、
  OIDCSettings.entra_id() / supabase() / auth0() の雛形から作る。

注意:
- PyJWKClient は同期（urllib）なので、依存は def（スレッドプールで実行）にしている。async def の中で verify を直接呼ばない。
- Entra ID のマルチテナント（issuer にテナントごとの値が入る）は、この単一 issuer の検証では扱えない。テナントの許可リストで issuer を検証する形に変える。
  Entra の v1 トークン（issuer が https://sts.windows.net/<tenant>/）を受けるなら、アプリ登録のマニフェストで
  accessTokenAcceptedVersion=2（requestedAccessTokenVersion）にするか、issuer を合わせる。
- 利用者の識別には sub を使う（Entra では oid＋tid の組を推奨）。トークンの中身（claims）をログにそのまま出さない。
"""
from __future__ import annotations

import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ASYMMETRIC_ALGORITHMS = frozenset({"RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"})
_SAFE_HEADER_VALUE = re.compile(r"^[\x20-\x21\x23-\x5b\x5d-\x7e]*$")  # RFC 6750 の error_description に使える文字


def _split(v: Any) -> Any:
    if isinstance(v, str):
        return [s.strip() for s in v.split(",") if s.strip()]
    return v


class OIDCSettings(BaseSettings):
    """JWT 検証の設定。環境変数は OIDC_ 接頭辞（一覧はカンマ区切り）。"""

    model_config = SettingsConfigDict(env_prefix="OIDC_", extra="ignore", frozen=True)

    issuer: str
    audience: Annotated[list[str], NoDecode] = Field(min_length=1)
    jwks_url: str
    algorithms: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["RS256"], min_length=1)
    #: 時刻（exp・nbf・iat）の許容ずれ（秒）
    leeway_seconds: int = Field(30, ge=0, le=300)
    required_claims: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["exp", "iat", "iss", "aud", "sub"])
    #: スコープを読むクレーム（空白区切りの文字列か配列）。ドット区切りで入れ子も読める（例: app_metadata.scopes）
    scope_claims: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["scp", "scope"])
    #: ロールを読むクレーム（文字列か配列）
    role_claims: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["roles"])
    jwks_cache_seconds: float = Field(300, gt=0)
    jwks_timeout_seconds: float = Field(5, gt=0, le=30)
    #: 未知の kid で JWKS を取り直す最短間隔（秒）
    jwks_refresh_cooldown_seconds: float = Field(30, ge=0)
    realm: str = "api"

    @field_validator("audience", "algorithms", "required_claims", "scope_claims", "role_claims", mode="before")
    @classmethod
    def _split_lists(cls, v: Any) -> Any:
        return _split(v)

    @field_validator("algorithms")
    @classmethod
    def _only_asymmetric(cls, v: list[str]) -> list[str]:
        bad = [a for a in v if a not in ASYMMETRIC_ALGORITHMS]
        if bad:
            raise ValueError(f"非対称アルゴリズムだけを許可する（HS256・none は不可）: {bad}")
        return v

    @field_validator("jwks_url")
    @classmethod
    def _https_only(cls, v: str) -> str:
        if not (v.startswith("https://") or re.match(r"^http://(localhost|127\.0\.0\.1)(:\d+)?/", v)):
            raise ValueError("jwks_url は https://（ローカル開発のみ http://localhost）")
        return v

    @field_validator("realm")
    @classmethod
    def _ascii_realm(cls, v: str) -> str:
        if not _SAFE_HEADER_VALUE.match(v):
            raise ValueError("realm は ASCII（\" と \\ を除く）")
        return v

    # --- よく使う IdP の雛形 ---

    @classmethod
    def entra_id(cls, tenant_id: str, audience: str | list[str], **overrides: Any) -> OIDCSettings:
        """Microsoft Entra ID（v2.0 のアクセストークン）。audience はアプリ登録のクライアント ID か api://... の ID。
        委任のスコープは scp、アプリのロール（アプリ専用トークンを含む）は roles。"""
        base = f"https://login.microsoftonline.com/{tenant_id}"
        return cls(**{"issuer": f"{base}/v2.0", "audience": audience, "jwks_url": f"{base}/discovery/v2.0/keys",
                      "scope_claims": ["scp"], "role_claims": ["roles"], **overrides})

    @classmethod
    def supabase(cls, project_url: str, **overrides: Any) -> OIDCSettings:
        """Supabase Auth（非対称の JWT 署名鍵を有効にしたプロジェクト）。project_url は https://<ref>.supabase.co。
        旧来の共有秘密（HS256）のプロジェクトでは JWKS が使えないので、署名鍵の移行を先に行う。"""
        url = project_url.rstrip("/")
        return cls(**{"issuer": f"{url}/auth/v1", "audience": ["authenticated"], "jwks_url": f"{url}/auth/v1/.well-known/jwks.json",
                      "algorithms": ["ES256", "RS256"], "scope_claims": [], "role_claims": ["app_metadata.roles"], **overrides})

    @classmethod
    def auth0(cls, domain: str, audience: str | list[str], **overrides: Any) -> OIDCSettings:
        """Auth0。domain は <tenant>.<region>.auth0.com かカスタムドメイン。issuer は末尾の / まで一致させる。
        RBAC の permissions（API の設定で「Add Permissions in the Access Token」）もスコープとして読む。"""
        return cls(**{"issuer": f"https://{domain}/", "audience": audience, "jwks_url": f"https://{domain}/.well-known/jwks.json",
                      "scope_claims": ["scope", "permissions"], "role_claims": [], **overrides})


# --- 検証 ---------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Principal:
    """検証済みの利用者。claims は検証済みのクレーム全体（読み取り専用として扱う）。"""

    subject: str
    scopes: frozenset[str] = frozenset()
    roles: frozenset[str] = frozenset()
    claims: Mapping[str, Any] = field(default_factory=dict, repr=False)


class TokenRejected(Exception):
    """トークンを受け付けない。description は WWW-Authenticate に入れる英語（ASCII）、message は本文用。"""

    def __init__(self, description: str, message: str) -> None:
        super().__init__(message)
        self.description = description
        self.message = message


class JWKSUnavailable(Exception):
    """JWKS を取得できない（IdP 側・ネットワークの障害）。認証の失敗ではない。"""


class JWTVerifier:
    """アクセストークンを検証して Principal を返す。アプリで 1 つ作って使い回す（JWKS のキャッシュを共有する）。"""

    def __init__(self, settings: OIDCSettings, jwk_client: jwt.PyJWKClient | None = None) -> None:
        self.settings = settings
        self._jwks = jwk_client or jwt.PyJWKClient(
            settings.jwks_url,
            cache_jwk_set=True,
            lifespan=settings.jwks_cache_seconds,
            timeout=settings.jwks_timeout_seconds,
            cooldown_duration=settings.jwks_refresh_cooldown_seconds,
        )

    def verify(self, token: str) -> Principal:
        s = self.settings
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError:
            raise TokenRejected("malformed token", "トークンの形式が不正") from None
        alg, kid = header.get("alg"), header.get("kid")
        if alg not in s.algorithms:
            raise TokenRejected("unsupported algorithm", "許可していない署名アルゴリズム")
        if not isinstance(kid, str) or not kid:
            raise TokenRejected("missing kid", "トークンに kid がない")
        try:
            key = self._jwks.get_signing_key(kid)
        except jwt.PyJWKClientConnectionError as e:
            raise JWKSUnavailable(str(e)) from e
        except jwt.PyJWKClientError:
            raise TokenRejected("signing key not found", "署名鍵が見つからない") from None
        except jwt.PyJWKSetError as e:
            raise JWKSUnavailable(str(e)) from e
        try:
            claims = jwt.decode(
                token, key=key, algorithms=[alg], audience=s.audience, issuer=s.issuer, leeway=s.leeway_seconds,
                options={"require": s.required_claims},
            )
        except jwt.ExpiredSignatureError:
            raise TokenRejected("token expired", "トークンの有効期限が切れている") from None
        except jwt.InvalidAudienceError:
            raise TokenRejected("invalid audience", "トークンの対象（aud）が違う") from None
        except jwt.InvalidIssuerError:
            raise TokenRejected("invalid issuer", "トークンの発行者（iss）が違う") from None
        except jwt.MissingRequiredClaimError as e:
            name = e.claim if _SAFE_HEADER_VALUE.match(e.claim) else "?"
            raise TokenRejected(f"missing claim {name}", f"必須のクレーム {e.claim} がない") from None
        except jwt.ImmatureSignatureError:
            raise TokenRejected("token not yet valid", "トークンがまだ有効になっていない") from None
        except jwt.InvalidSignatureError:
            raise TokenRejected("invalid signature", "署名が一致しない") from None
        except jwt.PyJWTError:  # 鍵の種類の不一致（InvalidKeyError）なども含む
            raise TokenRejected("invalid token", "トークンを検証できない") from None
        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub:
            raise TokenRejected("missing claim sub", "必須のクレーム sub がない")
        return Principal(subject=sub, scopes=frozenset(_values(claims, s.scope_claims, split=True)),
                         roles=frozenset(_values(claims, s.role_claims, split=False)), claims=claims)


def _claim(claims: Mapping[str, Any], name: str) -> Any:
    """そのままの名前（https://example.com/roles のような名前空間つきを含む）を先に見て、なければドット区切りで辿る。"""
    if name in claims:
        return claims[name]
    cur: Any = claims
    for part in name.split("."):
        if not isinstance(cur, Mapping) or part not in cur:
            return None
        cur = cur[part]
    return cur


def _values(claims: Mapping[str, Any], names: Iterable[str], *, split: bool) -> set[str]:
    out: set[str] = set()
    for name in names:
        v = _claim(claims, name)
        if isinstance(v, str):
            out.update(v.split() if split else [v])
        elif isinstance(v, list):
            out.update(x for x in v if isinstance(x, str))
    return out


# --- FastAPI の依存 -----------------------------------------------------------------------------

bearer_scheme = HTTPBearer(auto_error=False, bearerFormat="JWT", description="OIDC のアクセストークン")


def get_verifier(request: Request) -> JWTVerifier:
    """既定は app.state.jwt_verifier。テストでは app.dependency_overrides[get_verifier] で差し替えてもよい。"""
    verifier = getattr(request.app.state, "jwt_verifier", None)
    if verifier is None:
        raise RuntimeError("app.state.jwt_verifier が未設定（起動時に JWTVerifier(OIDCSettings(...)) を入れる）")
    return verifier


def _challenge(realm: str, **params: str) -> str:
    parts = [f'realm="{realm}"'] + [f'{k}="{v}"' for k, v in params.items() if _SAFE_HEADER_VALUE.match(v)]
    return "Bearer " + ", ".join(parts)


def _authenticate(request: Request, credentials: HTTPAuthorizationCredentials | None, verifier: JWTVerifier,
                  *, optional: bool) -> Principal | None:
    realm = verifier.settings.realm
    if credentials is None:
        if request.headers.get("authorization"):  # Basic など Bearer 以外
            raise HTTPException(401, detail="Authorization は Bearer で送る",
                                headers={"WWW-Authenticate": _challenge(realm, error="invalid_request")})
        if optional:
            return None
        raise HTTPException(401, detail="認証が必要", headers={"WWW-Authenticate": _challenge(realm)})
    try:
        return verifier.verify(credentials.credentials)
    except TokenRejected as e:
        raise HTTPException(401, detail=e.message, headers={
            "WWW-Authenticate": _challenge(realm, error="invalid_token", error_description=e.description)}) from None
    except JWKSUnavailable:
        raise HTTPException(503, detail="認証基盤に接続できない。しばらくして再試行する", headers={"Retry-After": "30"}) from None


# def にしているのは、JWKS の取得（同期の HTTP）でイベントループを止めないため（FastAPI がスレッドプールで実行する）
def get_principal(request: Request,
                  credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
                  verifier: Annotated[JWTVerifier, Depends(get_verifier)]) -> Principal:
    """認証必須。Depends(get_principal) で Principal を受け取る。"""
    principal = _authenticate(request, credentials, verifier, optional=False)
    assert principal is not None
    return principal


def get_optional_principal(request: Request,
                           credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
                           verifier: Annotated[JWTVerifier, Depends(get_verifier)]) -> Principal | None:
    """トークンがなければ None。あるのに不正なら 401（黙って匿名にしない）。"""
    return _authenticate(request, credentials, verifier, optional=True)


def require_scopes(*scopes: str) -> Callable[..., Principal]:
    """指定したスコープをすべて持つことを要求する。例: Depends(require_scopes("items.read"))。"""
    needed = frozenset(scopes)

    def checker(principal: Annotated[Principal, Depends(get_principal)],
                verifier: Annotated[JWTVerifier, Depends(get_verifier)]) -> Principal:
        if not needed <= principal.scopes:
            raise HTTPException(403, detail="この操作に必要な権限（スコープ）がない", headers={
                "WWW-Authenticate": _challenge(verifier.settings.realm, error="insufficient_scope", scope=" ".join(sorted(needed)))})
        return principal

    return checker


def require_roles(*roles: str) -> Callable[..., Principal]:
    """指定したロールのどれか 1 つを持つことを要求する。例: Depends(require_roles("Admin", "Approver"))。"""
    allowed = frozenset(roles)

    def checker(principal: Annotated[Principal, Depends(get_principal)]) -> Principal:
        if not allowed & principal.roles:
            raise HTTPException(403, detail="この操作に必要なロールがない")
        return principal

    return checker
