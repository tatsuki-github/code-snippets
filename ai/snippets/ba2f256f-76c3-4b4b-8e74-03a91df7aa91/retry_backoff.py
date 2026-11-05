"""指数バックオフ + ジッターで再試行するデコレーター / 関数。"""
from __future__ import annotations

import functools
import random
import time
from typing import Callable, Tuple, Type, TypeVar

T = TypeVar("T")


def retry(
    attempts: int = 3,
    base_delay: float = 0.5,
    factor: float = 2.0,
    max_delay: float = 30.0,
    jitter: float = 0.1,
    exceptions: Tuple[Type[BaseException], ...] = (Exception,),
    sleep: Callable[[float], None] = time.sleep,
) -> Callable[[Callable[..., T]], Callable[..., T]]:
    """例外が発生したら最大 ``attempts`` 回まで再試行する。

    待ち時間は ``base_delay * factor**n``（最大 ``max_delay``）に、
    ±``jitter`` の割合のランダム揺らぎを加えたもの。
    最後の試行で失敗した場合は元の例外をそのまま送出する。
    """
    if attempts < 1:
        raise ValueError("attempts must be >= 1")

    def decorator(fn: Callable[..., T]) -> Callable[..., T]:
        @functools.wraps(fn)
        def wrapper(*args, **kwargs) -> T:
            for n in range(attempts):
                try:
                    return fn(*args, **kwargs)
                except exceptions:
                    if n == attempts - 1:
                        raise
                    delay = min(max_delay, base_delay * (factor**n))
                    delay *= 1 + random.uniform(-jitter, jitter)
                    sleep(max(0.0, delay))
            raise AssertionError("unreachable")

        return wrapper

    return decorator
