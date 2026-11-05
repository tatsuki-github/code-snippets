"""トークンバケット方式のレートリミッター（スレッドセーフ）。"""
import threading
import time
from typing import Callable


class TokenBucket:
    """``rate`` トークン/秒で補充され、最大 ``capacity`` まで溜まる。"""

    def __init__(self, rate: float, capacity: float, clock: Callable[[], float] = time.monotonic) -> None:
        if rate <= 0 or capacity <= 0:
            raise ValueError("rate and capacity must be positive")
        self._rate = rate
        self._capacity = capacity
        self._clock = clock
        self._tokens = capacity
        self._updated = clock()
        self._lock = threading.Lock()

    def _refill(self) -> None:
        now = self._clock()
        self._tokens = min(self._capacity, self._tokens + (now - self._updated) * self._rate)
        self._updated = now

    def _check(self, tokens: float) -> None:
        if tokens <= 0 or tokens > self._capacity:
            raise ValueError("tokens must be in (0, capacity]")

    def try_acquire(self, tokens: float = 1.0) -> bool:
        """トークンを消費できれば True。足りなければ消費せず False。"""
        self._check(tokens)
        with self._lock:
            self._refill()
            if self._tokens >= tokens:
                self._tokens -= tokens
                return True
            return False

    def wait_time(self, tokens: float = 1.0) -> float:
        """必要なトークンが溜まるまでの待ち秒数（すぐ使えるなら 0）。"""
        self._check(tokens)
        with self._lock:
            self._refill()
            missing = tokens - self._tokens
            return max(0.0, missing / self._rate)
