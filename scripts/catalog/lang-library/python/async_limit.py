"""asyncio の同時実行数の制限つき一括実行（タイムアウト・再試行・結果の順序保持）。標準ライブラリのみ。"""
from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from typing import TypeVar

T = TypeVar("T")


async def gather_limited(
    factories: Sequence[Callable[[], Awaitable[T]]],
    *,
    limit: int = 10,
    timeout: float | None = None,
    retries: int = 0,
    retry_delay: float = 0.5,
    return_exceptions: bool = False,
) -> list[T | BaseException]:
    """factories（呼ぶと awaitable を返す関数）を、同時に limit 個までで実行し、入力と同じ順序で結果を返す。

    - 1 つ失敗したとき、return_exceptions=False なら残りをキャンセルして例外を投げる（既定）
    - timeout は 1 回の実行ごと。retries 回まで、retry_delay 秒（倍々）あけて再試行する
    - coroutine そのものではなく「関数」を受け取るので、limit を超えて先に動き出さない
    """
    if limit < 1:
        raise ValueError("limit は 1 以上にしてください")
    sem = asyncio.Semaphore(limit)

    async def run(factory: Callable[[], Awaitable[T]]) -> T:
        async with sem:
            delay = retry_delay
            for attempt in range(retries + 1):
                try:
                    coro = factory()
                    return await (asyncio.wait_for(coro, timeout) if timeout else coro)
                except asyncio.CancelledError:
                    raise
                except Exception:
                    if attempt == retries:
                        raise
                    await asyncio.sleep(delay)
                    delay *= 2
        raise AssertionError("到達しない")

    tasks = [asyncio.ensure_future(run(f)) for f in factories]
    try:
        return list(await asyncio.gather(*tasks, return_exceptions=return_exceptions))
    except BaseException:
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        raise
