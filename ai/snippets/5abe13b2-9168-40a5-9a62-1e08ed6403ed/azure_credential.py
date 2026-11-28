"""Azure の資格情報を 1 か所で作って使い回す（ローカルは開発者の資格情報、Azure 上はマネージド ID）。

- ローカル: ``DefaultAzureCredential``（``az login`` / ``azd auth login`` / VS Code など）。
  マネージド ID とワークロード ID は除外する（IMDS の探索待ちで初回が遅くなるのを避ける）。
- Azure 上（App Service / Functions / Container Apps）: ``ManagedIdentityCredential``。
  ``AZURE_CLIENT_ID`` があればユーザー割り当て、なければシステム割り当て。
- AKS のワークロード ID: ``WorkloadIdentityCredential``（Webhook が環境変数を注入する）。
- どちらでも動かしたいスクリプト: ``ChainedTokenCredential(マネージド ID → Azure CLI)``。

選択は環境変数 ``AZURE_CREDENTIAL_KIND``（managed_identity / workload_identity / developer / chained）で
明示でき、未指定なら実行環境の環境変数から推定する。Azure VM は環境変数が出ないので明示すること。
資格情報はトークンをキャッシュするので、プロセスで 1 つ作って全クライアントに渡す（毎回作らない）。
"""
from __future__ import annotations

import os
import threading
import time
from collections.abc import Mapping
from typing import Literal, Union

from azure.core.credentials import AccessTokenInfo, SupportsTokenInfo, TokenCredential
from azure.identity import (
    AzureCliCredential,
    ChainedTokenCredential,
    DefaultAzureCredential,
    ManagedIdentityCredential,
    WorkloadIdentityCredential,
)

CredentialKind = Literal["managed_identity", "workload_identity", "developer", "chained"]
AzureCredential = Union[TokenCredential, SupportsTokenInfo]

KIND_ENV = "AZURE_CREDENTIAL_KIND"

# よく使うスコープ（リソース ID + "/.default"）。
SCOPES: dict[str, str] = {
    "arm": "https://management.azure.com/.default",
    "storage": "https://storage.azure.com/.default",
    "keyvault": "https://vault.azure.net/.default",
    "servicebus": "https://servicebus.azure.net/.default",
    "cognitive": "https://cognitiveservices.azure.com/.default",
    "sql": "https://database.windows.net/.default",
    "graph": "https://graph.microsoft.com/.default",
}


def detect_credential_kind(env: Mapping[str, str] | None = None) -> CredentialKind:
    """環境変数から使う資格情報の種類を決める。``AZURE_CREDENTIAL_KIND`` が最優先。"""
    env = os.environ if env is None else env
    explicit = (env.get(KIND_ENV) or "").strip().lower()
    if explicit:
        if explicit not in ("managed_identity", "workload_identity", "developer", "chained"):
            raise ValueError(
                f"{KIND_ENV} は managed_identity / workload_identity / developer / chained のいずれかです: {explicit}"
            )
        return explicit  # type: ignore[return-value]
    # AKS のワークロード ID（Webhook がトークンファイルのパスを注入する）。
    if env.get("AZURE_FEDERATED_TOKEN_FILE"):
        return "workload_identity"
    # App Service / Functions / Container Apps は ID を有効にすると IDENTITY_ENDPOINT が入る（古い環境は MSI_ENDPOINT）。
    if env.get("IDENTITY_ENDPOINT") or env.get("MSI_ENDPOINT"):
        return "managed_identity"
    # ID を有効にし忘れた App Service でも、開発者の資格情報に落ちずに分かりやすく失敗させる。
    # ローカルの Functions ホストなどでこれらが入っていて誤判定するなら AZURE_CREDENTIAL_KIND=developer を指定する。
    if env.get("WEBSITE_SITE_NAME") or env.get("CONTAINER_APP_NAME"):
        return "managed_identity"
    return "developer"


def build_credential(env: Mapping[str, str] | None = None) -> AzureCredential:
    """種類に応じた資格情報を新しく作る。通常は :func:`get_credential` で使い回す。"""
    env = os.environ if env is None else env
    kind = detect_credential_kind(env)
    client_id = env.get("AZURE_CLIENT_ID") or None  # ユーザー割り当て ID のクライアント ID（秘密ではない）
    if kind == "managed_identity":
        return ManagedIdentityCredential(client_id=client_id)
    if kind == "workload_identity":
        # tenant_id / client_id / token_file_path は既定で環境変数（AZURE_*）から読まれる。
        return WorkloadIdentityCredential()
    if kind == "chained":
        return ChainedTokenCredential(ManagedIdentityCredential(client_id=client_id), AzureCliCredential())
    # developer: 秘密を環境変数に置く EnvironmentCredential も除外し、開発者のサインインだけを使う。
    return DefaultAzureCredential(
        exclude_environment_credential=True,
        exclude_managed_identity_credential=True,
        exclude_workload_identity_credential=True,
        exclude_interactive_browser_credential=True,
    )


_lock = threading.Lock()
_shared: AzureCredential | None = None


def get_credential() -> AzureCredential:
    """プロセスで共有する資格情報を返す（初回だけ作る。スレッドセーフ）。"""
    global _shared
    if _shared is None:
        with _lock:
            if _shared is None:
                _shared = build_credential()
    return _shared


def close_credential() -> None:
    """共有の資格情報を閉じて捨てる（シャットダウン時やテストで使う）。"""
    global _shared
    with _lock:
        cred, _shared = _shared, None
    close = getattr(cred, "close", None)
    if callable(close):
        close()


def get_access_token(credential: AzureCredential, scope: str) -> AccessTokenInfo:
    """トークンを取得する。SDK のクライアントに渡すなら不要（クライアントが自分で取る）。

    REST を直接呼ぶときだけ使う。資格情報側がキャッシュと期限前の更新をするので、呼び出し側で保持しなくてよい。
    """
    if not scope.endswith("/.default"):
        raise ValueError(f"スコープは '<リソース>/.default' の形で指定してください: {scope}")
    if hasattr(credential, "get_token_info"):
        return credential.get_token_info(scope)  # type: ignore[union-attr]
    tok = credential.get_token(scope)  # type: ignore[union-attr]
    return AccessTokenInfo(tok.token, tok.expires_on)


def bearer_header(credential: AzureCredential, scope: str) -> dict[str, str]:
    """``{"Authorization": "Bearer …"}`` を返す。値はログに出さないこと。"""
    return {"Authorization": f"Bearer {get_access_token(credential, scope).token}"}


def seconds_until_expiry(info: AccessTokenInfo, now: float | None = None) -> float:
    """トークンの残り秒数（負なら期限切れ）。長い処理の前に余裕があるか確かめる用途。"""
    return info.expires_on - (time.time() if now is None else now)
