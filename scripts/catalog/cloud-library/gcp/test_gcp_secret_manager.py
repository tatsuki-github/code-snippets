"""gcp_secret_manager のテスト（ネットワークなし。SecretManagerServiceClient は偽物）。"""
from __future__ import annotations

import threading
import time
from typing import Any

import pytest
from google.api_core import exceptions as gexc
from google.cloud import secretmanager

from gcp_secret_manager import (
    SecretAccessError,
    SecretCache,
    SecretIntegrityError,
    SecretNotFoundError,
    SecretVersionUnavailableError,
    access_secret_bytes,
    crc32c,
    crc32c_pure,
    secret_version_name,
)

P = "projects/p/secrets"


class FakeClient:
    """版ごとの値を持ち、本物と同じ AccessSecretVersionResponse（proto-plus）を返す。"""

    def __init__(self, values: dict[str, str], *, corrupt: bool = False, with_crc: bool = True, delay: float = 0.0) -> None:
        self.values, self.corrupt, self.with_crc, self.delay = values, corrupt, with_crc, delay
        self.calls: list[str] = []
        self._lock = threading.Lock()

    def access_secret_version(self, request: dict[str, str], timeout: float) -> secretmanager.AccessSecretVersionResponse:
        name = request["name"]
        with self._lock:
            self.calls.append(name)
        if self.delay:
            time.sleep(self.delay)
        if "/secrets/disabled/" in name:
            raise gexc.FailedPrecondition("version is disabled")
        if "/secrets/denied/" in name:
            raise gexc.PermissionDenied("denied")
        key = name
        if name.endswith("/latest"):
            prefix = name[: -len("latest")]
            keys = sorted((k for k in self.values if k.startswith(prefix)), key=lambda k: int(k.rsplit("/", 1)[1]))
            key = keys[-1] if keys else name
        if key not in self.values:
            raise gexc.NotFound("Secret not found")
        data = self.values[key].encode()
        payload = secretmanager.SecretPayload(data=data)
        if self.with_crc:
            payload.data_crc32c = crc32c(data) ^ (1 if self.corrupt else 0)
        return secretmanager.AccessSecretVersionResponse(name=key, payload=payload)


def test_crc32c_known_values() -> None:
    for f in (crc32c, crc32c_pure):
        assert f(b"123456789") == 0xE3069283
        assert f(b"") == 0
        assert f(bytes(32)) == 0x8A9136AA


def test_secret_version_name() -> None:
    assert secret_version_name("p", "api-key") == f"{P}/api-key/versions/latest"
    assert secret_version_name("p", "api-key", "12") == f"{P}/api-key/versions/12"
    assert secret_version_name("x", "projects/q/secrets/s/versions/3") == "projects/q/secrets/s/versions/3"
    for args in [("p", "a/b"), ("p", "s", "0"), ("", "s")]:
        with pytest.raises(ValueError):
            secret_version_name(*args)


def test_access_verifies_crc_and_maps_errors() -> None:
    ok = FakeClient({f"{P}/k/versions/1": "v1"})
    assert access_secret_bytes(ok, f"{P}/k/versions/1") == (b"v1", f"{P}/k/versions/1")
    assert access_secret_bytes(FakeClient({f"{P}/k/versions/1": "v1"}, with_crc=False), f"{P}/k/versions/1")[0] == b"v1"
    with pytest.raises(SecretIntegrityError) as ei:
        access_secret_bytes(FakeClient({f"{P}/k/versions/1": "top-secret"}, corrupt=True), f"{P}/k/versions/1")
    assert "top-secret" not in str(ei.value)
    with pytest.raises(SecretNotFoundError):
        access_secret_bytes(ok, f"{P}/none/versions/latest")
    with pytest.raises(SecretVersionUnavailableError):
        access_secret_bytes(ok, f"{P}/disabled/versions/1")
    with pytest.raises(SecretAccessError, match="secretAccessor"):
        access_secret_bytes(ok, f"{P}/denied/versions/1")


def test_cache_ttl_and_latest_rotation() -> None:
    values = {f"{P}/k/versions/1": "v1"}
    c = FakeClient(values)
    now = [0.0]
    cache = SecretCache(c, "p", ttl_seconds=10, clock=lambda: now[0])
    assert cache.get_str("k") == "v1"
    values[f"{P}/k/versions/2"] = "v2"
    now[0] = 9.9
    assert cache.get_str("k") == "v1"
    now[0] = 10.0
    assert cache.get_with_version("k") == (b"v2", f"{P}/k/versions/2")
    assert len(c.calls) == 2
    assert cache.get_str("k", "1") == "v1"  # 版指定は別のキー
    cache.invalidate("k")
    assert cache.get_str("k") == "v2"
    assert len(c.calls) == 4
    cache.invalidate()
    with pytest.raises(ValueError):
        SecretCache(c, "p", ttl_seconds=-1)


def test_cache_does_not_store_failures_and_dedupes_concurrent_calls() -> None:
    values: dict[str, str] = {}
    c = FakeClient(values, delay=0.05)
    cache = SecretCache(c, "p")
    with pytest.raises(SecretNotFoundError):
        cache.get_str("k")
    values[f"{P}/k/versions/1"] = "ok"
    results: list[str] = []
    threads = [threading.Thread(target=lambda: results.append(cache.get_str("k"))) for _ in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert results == ["ok"] * 5
    assert len(c.calls) == 2  # 失敗 1 回 + 同時 5 件を 1 回にまとめた


def test_get_json() -> None:
    cache = SecretCache(FakeClient({f"{P}/j/versions/1": '{"host": "db"}', f"{P}/bad/versions/1": "pw=123"}), "p")
    assert cache.get_json("j") == {"host": "db"}
    with pytest.raises(SecretAccessError) as ei:
        cache.get_json("bad")
    assert "123" not in str(ei.value) and ei.value.__cause__ is None
