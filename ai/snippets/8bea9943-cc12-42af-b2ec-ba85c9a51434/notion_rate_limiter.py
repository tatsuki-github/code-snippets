"""Notion API 用トークン単位レートリミッター（integration token 全体で共有）。"""
from __future__ import annotations

import os
import threading
import time
from typing import Dict

ENV_NOTION_RPS = "NOTION_REQUESTS_PER_SECOND"
DEFAULT_REQUESTS_PER_SECOND = 3.0


def notion_requests_per_second() -> float:
    raw = os.environ.get(ENV_NOTION_RPS, "").strip()
    if not raw:
        return DEFAULT_REQUESTS_PER_SECOND
    return float(raw)


class NotionRateLimiter:
    """固定間隔方式: 平均 requests_per_second を超えないよう送信前に待機する。"""

    def __init__(self, requests_per_second: float) -> None:
        if requests_per_second <= 0:
            raise ValueError("requests_per_second must be positive")
        self._min_interval = 1.0 / requests_per_second
        self._lock = threading.Lock()
        self._next_allowed_at = 0.0

    def acquire(self) -> None:
        with self._lock:
            now = time.monotonic()
            wait = self._next_allowed_at - now
            if wait > 0:
                time.sleep(wait)
                now = time.monotonic()
            self._next_allowed_at = max(now, self._next_allowed_at) + self._min_interval

    def backoff(self, seconds: float) -> None:
        if seconds <= 0:
            return
        with self._lock:
            now = time.monotonic()
            self._next_allowed_at = max(self._next_allowed_at, now) + seconds


_REGISTRY: Dict[str, NotionRateLimiter] = {}
_REGISTRY_LOCK = threading.Lock()


def notion_rate_limiter_for_token(token: str) -> NotionRateLimiter:
    with _REGISTRY_LOCK:
        if token not in _REGISTRY:
            _REGISTRY[token] = NotionRateLimiter(notion_requests_per_second())
        return _REGISTRY[token]


def clear_rate_limiter_registry_for_tests() -> None:
    """テスト用: レジストリを空にする。"""
    with _REGISTRY_LOCK:
        _REGISTRY.clear()
