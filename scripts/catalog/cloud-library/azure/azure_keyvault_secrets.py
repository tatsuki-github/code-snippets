"""Key Vault のシークレットを TTL つきでキャッシュして読む（azure-keyvault-secrets + マネージド ID）。

- 毎リクエスト Key Vault を呼ぶとスロットリング（キー コンテナーごとに 10 秒あたりの上限がある）と遅延の元になるので、
  TTL（既定 5 分）だけメモリに保持する。ローテーション後は TTL 以内に新しい値へ切り替わる。
- 同じ名前を同時に取りに行くのは 1 スレッドだけ（名前ごとのロック）。他のスレッドはその結果を待つ。
- 見つからない → SecretNotFoundError、無効化・期限切れ・有効化前 → SecretUnavailableError。どちらもキャッシュしない。
- 一時的な障害（ネットワーク・5xx）で更新に失敗したら、期限切れのキャッシュがあればそれを返す（stale_if_error）。

値はログに出さないこと（例外メッセージにも名前だけを入れている）。
必要なロール: 「Key Vault シークレット ユーザー」（RBAC モードのキー コンテナー）。
"""
from __future__ import annotations

import re
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Optional

from azure.core.exceptions import (
    AzureError,
    HttpResponseError,
    ResourceNotFoundError,
    ServiceRequestError,
    ServiceResponseError,
)
from azure.core.credentials import TokenCredential
from azure.keyvault.secrets import SecretClient

_NAME = re.compile(r"^[0-9A-Za-z-]{1,127}$")


def _is_transient(e: AzureError) -> bool:
    """ネットワーク障害・429・5xx だけを一時障害とみなす（権限不足の 401/403 は古い値で隠さない）。"""
    if isinstance(e, (ServiceRequestError, ServiceResponseError)):
        return True
    status = getattr(e, "status_code", None)
    return isinstance(e, HttpResponseError) and status is not None and (status == 429 or status >= 500)


class SecretNotFoundError(KeyError):
    """シークレット（またはそのバージョン）が存在しない。"""


class SecretUnavailableError(Exception):
    """シークレットはあるが使えない（無効化・期限切れ・有効化前）。"""


@dataclass
class _Entry:
    value: str
    version: Optional[str]
    fetched_at: float


def create_secret_client(vault_name_or_url: str, credential: TokenCredential, **kwargs: Any) -> SecretClient:
    """キー コンテナー名（my-vault）か URL（https://my-vault.vault.azure.net/）から SecretClient を作る。"""
    url = vault_name_or_url if vault_name_or_url.startswith("https://") else f"https://{vault_name_or_url}.vault.azure.net/"
    return SecretClient(vault_url=url, credential=credential, **kwargs)


class CachedSecrets:
    def __init__(
        self,
        client: SecretClient,
        ttl_seconds: float = 300.0,
        *,
        stale_if_error: bool = True,
        clock: Callable[[], float] = time.monotonic,
        now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds は 0 より大きくしてください")
        self._client = client
        self._ttl = ttl_seconds
        self._stale_if_error = stale_if_error
        self._clock = clock
        self._now = now
        self._cache: dict[tuple[str, Optional[str]], _Entry] = {}
        self._locks: dict[tuple[str, Optional[str]], threading.Lock] = {}
        self._guard = threading.Lock()

    def get(self, name: str, version: Optional[str] = None) -> str:
        """値を返す（キャッシュが新しければ Key Vault を呼ばない）。"""
        if not _NAME.match(name):
            raise ValueError(f"シークレット名が不正です（英数字とハイフン 1〜127 文字）: {name}")
        key = (name, version)
        hit = self._fresh(key)
        if hit is not None:
            return hit.value
        with self._lock_for(key):
            hit = self._fresh(key)  # 待っている間に他のスレッドが取ってきたかもしれない
            if hit is not None:
                return hit.value
            try:
                entry = self._fetch(name, version)
            except (SecretNotFoundError, SecretUnavailableError):
                with self._guard:
                    self._cache.pop(key, None)
                raise
            except AzureError as e:
                stale = self._cache.get(key)
                if self._stale_if_error and stale is not None and _is_transient(e):
                    return stale.value  # 一時障害の間は前回の値で動き続ける
                raise
            with self._guard:
                self._cache[key] = entry
            return entry.value

    def get_optional(self, name: str, default: Optional[str] = None) -> Optional[str]:
        """無ければ default（任意の設定値向け）。無効化などは例外のまま。"""
        try:
            return self.get(name)
        except SecretNotFoundError:
            return default

    def invalidate(self, name: Optional[str] = None) -> None:
        """キャッシュを捨てる（ローテーション直後や 401 を受けたとき）。name 省略で全部。"""
        with self._guard:
            if name is None:
                self._cache.clear()
            else:
                for k in [k for k in self._cache if k[0] == name]:
                    del self._cache[k]

    def cached_version(self, name: str) -> Optional[str]:
        """いまキャッシュしている最新版のバージョン ID（ローテーション確認用）。"""
        with self._guard:
            e = self._cache.get((name, None))
            return e.version if e else None

    def _fresh(self, key: tuple[str, Optional[str]]) -> Optional[_Entry]:
        with self._guard:
            e = self._cache.get(key)
        if e is not None and self._clock() - e.fetched_at < self._ttl:
            return e
        return None

    def _lock_for(self, key: tuple[str, Optional[str]]) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def _fetch(self, name: str, version: Optional[str]) -> _Entry:
        try:
            secret = self._client.get_secret(name, version)
        except ResourceNotFoundError as e:
            raise SecretNotFoundError(f"シークレットが見つかりません: {name}") from e
        except HttpResponseError as e:
            # 無効化されたシークレットは 403（Forbidden / SecretDisabled）で返る。権限不足の 403 とは本文で区別する。
            if e.status_code == 403 and "disabled" in str(e.message or e).lower():
                raise SecretUnavailableError(f"シークレットは無効化されています: {name}") from e
            raise
        props = secret.properties
        now = self._now()
        if props.enabled is False:
            raise SecretUnavailableError(f"シークレットは無効化されています: {name}")
        if props.expires_on is not None and props.expires_on <= now:
            raise SecretUnavailableError(f"シークレットの有効期限が切れています: {name}")
        if props.not_before is not None and props.not_before > now:
            raise SecretUnavailableError(f"シークレットはまだ有効になっていません: {name}")
        if secret.value is None:
            raise SecretUnavailableError(f"シークレットに値がありません: {name}")
        return _Entry(secret.value, props.version, self._clock())
