"""Secret Manager からの秘密の値の取得（公式 SDK google-cloud-secret-manager・ADC）。鍵ファイルは使わない。

認証は ADC: Cloud Run / Functions ではアタッチしたサービスアカウント（roles/secretmanager.secretAccessor）、
ローカルでは ``gcloud auth application-default login``。プロジェクト ID は引数か環境変数で渡す。

提供: access_secret_version（latest か版番号）・CRC32C の検証（payload.data_crc32c がある場合。google_crc32c が
なければ標準ライブラリだけで計算）・TTL キャッシュ（スレッド安全）・NotFound などの例外の整理。
値はログに出さない（例外のメッセージにも入れない）。再試行は SDK 既定に任せる。
"""
from __future__ import annotations

import json
import re
import threading
import time
from typing import Any, Callable, Optional

from google.api_core import exceptions as gexc
from google.cloud.secretmanager import SecretManagerServiceClient

try:  # C 実装があれば使う（google-cloud-secret-manager の依存で通常は入っている）
    import google_crc32c

    def crc32c(data: bytes) -> int:
        """CRC32C（Castagnoli）を計算する。"""
        return int(google_crc32c.value(data))

except ImportError:  # pragma: no cover - 環境による
    google_crc32c = None  # type: ignore[assignment]

    def crc32c(data: bytes) -> int:
        """CRC32C（Castagnoli）を計算する。"""
        return crc32c_pure(data)


def _make_table() -> list[int]:
    table = []
    for n in range(256):
        c = n
        for _ in range(8):
            c = (c >> 1) ^ 0x82F63B78 if c & 1 else c >> 1
        table.append(c)
    return table


_TABLE = _make_table()


def crc32c_pure(data: bytes) -> int:
    """標準ライブラリだけで CRC32C を計算する（反転多項式 0x82F63B78）。"""
    c = 0xFFFFFFFF
    for b in data:
        c = _TABLE[(c ^ b) & 0xFF] ^ (c >> 8)
    return c ^ 0xFFFFFFFF


class SecretAccessError(Exception):
    """シークレットの取得に失敗した。"""


class SecretNotFoundError(SecretAccessError):
    """シークレットか版が存在しない（NotFound）。"""


class SecretVersionUnavailableError(SecretAccessError):
    """版が無効化・破棄されている（FailedPrecondition）。"""


class SecretIntegrityError(SecretAccessError):
    """受け取ったデータの CRC32C が一致しない（転送中の破損）。"""


_SECRET_ID = re.compile(r"^[A-Za-z0-9_-]{1,255}$")
_FULL = re.compile(r"^projects/([^/]+)/secrets/([^/]+)/versions/([^/]+)$")


def secret_version_name(project_id: str, secret: str, version: str = "latest") -> str:
    """projects/{p}/secrets/{s}/versions/{v} を組み立てる。完全な名前を渡したらそのまま検証して返す。"""
    m = _FULL.match(secret)
    p, s, v = (m.group(1), m.group(2), m.group(3)) if m else (project_id, secret, version)
    if not p or not re.match(r"^[A-Za-z0-9.:-]+$", p):
        raise ValueError("プロジェクト ID が不正です")
    if not _SECRET_ID.match(s):
        raise ValueError(f"シークレット名が不正です（英数字・_・- で 255 文字まで）: {s}")
    if v != "latest" and not re.match(r"^[1-9][0-9]*$", v):
        raise ValueError(f"版は latest か 1 以上の番号にしてください: {v}")
    return f"projects/{p}/secrets/{s}/versions/{v}"


def _has_crc(payload: Any) -> bool:
    # proto-plus のメッセージは `in` で「値が設定されているか」を判定できる（未設定でも属性は 0 を返すため）。
    try:
        return "data_crc32c" in payload
    except TypeError:
        return getattr(payload, "data_crc32c", None) is not None


def access_secret_bytes(client: SecretManagerServiceClient, name: str, *, timeout: float = 30.0) -> tuple[bytes, str]:
    """1 回取得して CRC32C を検証し、(値, 実際の版の名前) を返す（キャッシュなし）。"""
    try:
        response = client.access_secret_version(request={"name": name}, timeout=timeout)
    except gexc.NotFound as e:
        raise SecretNotFoundError(f"{name} が見つかりません（シークレット名・版・プロジェクトを確認してください）") from e
    except gexc.FailedPrecondition as e:
        raise SecretVersionUnavailableError(f"{name} は無効化または破棄されています") from e
    except gexc.PermissionDenied as e:
        raise SecretAccessError(f"{name} を読む権限がありません（roles/secretmanager.secretAccessor が必要です）") from e
    payload = response.payload
    data = bytes(payload.data)
    if _has_crc(payload) and crc32c(data) != int(payload.data_crc32c):
        raise SecretIntegrityError(f"{name} の CRC32C が一致しません（転送中に破損した可能性があります）")
    return data, response.name or name


class SecretCache:
    """TTL 付きのキャッシュ。プロセスで 1 つ作り、使う時に取得する（ローテーションに追従するため）。

    失敗はキャッシュしない。同じ名前の取得が同時に来ても 1 回の呼び出しにまとめる（名前ごとのロック）。
    """

    def __init__(self, client: SecretManagerServiceClient, project_id: str, *, ttl_seconds: float = 300.0, clock: Callable[[], float] = time.monotonic) -> None:
        if ttl_seconds < 0:
            raise ValueError("ttl_seconds は 0 以上にしてください")
        self._client, self._project_id, self._ttl, self._clock = client, project_id, ttl_seconds, clock
        self._entries: dict[str, tuple[float, bytes, str]] = {}
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()

    def _lock_for(self, name: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(name, threading.Lock())

    def get_with_version(self, secret: str, version: str = "latest") -> tuple[bytes, str]:
        """(値, 実際の版の名前) を返す。latest がどの版だったかを記録したいときに使う。"""
        name = secret_version_name(self._project_id, secret, version)
        hit = self._entries.get(name)
        if hit and hit[0] > self._clock():
            return hit[1], hit[2]
        with self._lock_for(name):
            hit = self._entries.get(name)  # 待っている間に他のスレッドが取得したかもしれない
            if hit and hit[0] > self._clock():
                return hit[1], hit[2]
            data, version_name = access_secret_bytes(self._client, name)
            self._entries[name] = (self._clock() + self._ttl, data, version_name)
            return data, version_name

    def get_bytes(self, secret: str, version: str = "latest") -> bytes:
        return self.get_with_version(secret, version)[0]

    def get_str(self, secret: str, version: str = "latest") -> str:
        return self.get_bytes(secret, version).decode("utf-8")

    def get_json(self, secret: str, version: str = "latest") -> Any:
        """JSON として解析する（失敗しても値はメッセージに含めない）。"""
        try:
            return json.loads(self.get_str(secret, version))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise SecretAccessError(f"{secret} の値が JSON ではありません") from None

    def invalidate(self, secret: Optional[str] = None, version: str = "latest") -> None:
        """認証エラーなどで値の更新を疑うとき、キャッシュを捨てる（引数なしで全部）。"""
        if secret is None:
            self._entries.clear()
        else:
            self._entries.pop(secret_version_name(self._project_id, secret, version), None)
