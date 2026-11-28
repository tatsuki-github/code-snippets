import threading
import time
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Optional

import pytest
from azure.core.exceptions import HttpResponseError, ResourceNotFoundError, ServiceRequestError

from azure_keyvault_secrets import CachedSecrets, SecretNotFoundError, SecretUnavailableError, create_secret_client

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)


def secret(value, version="v1", enabled=True, expires_on=None, not_before=None):
    props = SimpleNamespace(enabled=enabled, expires_on=expires_on, not_before=not_before, version=version)
    return SimpleNamespace(value=value, properties=props)


class FakeClient:
    def __init__(self, secrets=None):
        self.secrets = dict(secrets or {})
        self.calls: list = []
        self.error: Optional[Exception] = None
        self.delay = 0.0

    def get_secret(self, name, version=None):
        self.calls.append((name, version))
        if self.delay:
            time.sleep(self.delay)
        if self.error:
            raise self.error
        if name not in self.secrets:
            raise ResourceNotFoundError("SecretNotFound")
        return self.secrets[name]


def make(client, clock):
    return CachedSecrets(client, ttl_seconds=60, clock=lambda: clock[0], now=lambda: NOW)  # type: ignore[arg-type]


def test_caches_until_ttl_then_refreshes():
    clock = [0.0]
    client = FakeClient({"db-password": secret("one")})
    cache = make(client, clock)
    assert cache.get("db-password") == "one"
    client.secrets["db-password"] = secret("two", version="v2")
    clock[0] = 59
    assert cache.get("db-password") == "one" and len(client.calls) == 1
    clock[0] = 61
    assert cache.get("db-password") == "two" and cache.cached_version("db-password") == "v2"
    cache.invalidate("db-password")
    cache.get("db-password")
    assert len(client.calls) == 3


def test_not_found_and_optional():
    clock = [0.0]
    cache = make(FakeClient(), clock)
    with pytest.raises(SecretNotFoundError):
        cache.get("missing")
    assert cache.get_optional("missing", "fallback") == "fallback"
    with pytest.raises(ValueError):
        cache.get("bad_name")


def test_disabled_expired_not_yet_valid():
    clock = [0.0]
    client = FakeClient({
        "off": secret("x", enabled=False),
        "old": secret("x", expires_on=NOW - timedelta(seconds=1)),
        "future": secret("x", not_before=NOW + timedelta(days=1)),
    })
    cache = make(client, clock)
    for name in ["off", "old", "future"]:
        with pytest.raises(SecretUnavailableError):
            cache.get(name)
    err = HttpResponseError(message="Operation get is not allowed on a disabled secret.")
    err.status_code = 403
    client.error = err
    with pytest.raises(SecretUnavailableError, match="無効化"):
        cache.get("any")


def test_stale_value_on_transient_error_but_not_on_forbidden():
    clock = [0.0]
    client = FakeClient({"k": secret("cached")})
    cache = make(client, clock)
    cache.get("k")
    clock[0] = 120
    client.error = ServiceRequestError("network down")
    assert cache.get("k") == "cached"
    forbidden = HttpResponseError(message="Caller is not authorized")
    forbidden.status_code = 403
    client.error = forbidden
    with pytest.raises(HttpResponseError):
        cache.get("k")


def test_concurrent_callers_fetch_once():
    clock = [0.0]
    client = FakeClient({"k": secret("v")})
    client.delay = 0.05
    cache = make(client, clock)
    results: list = []
    threads = [threading.Thread(target=lambda: results.append(cache.get("k"))) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert results == ["v"] * 8 and len(client.calls) == 1


def test_create_secret_client_from_name():
    c = create_secret_client("my-vault", credential=object())  # type: ignore[arg-type]
    assert c.vault_url == "https://my-vault.vault.azure.net"
    c.close()
