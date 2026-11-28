import asyncio

from async_limit import gather_limited

running = 0
peak = 0


async def fetch(i: int) -> int:
    global running, peak
    running += 1
    peak = max(peak, running)
    await asyncio.sleep(0.01)
    running -= 1
    return i * 2


async def main():
    results = await gather_limited([lambda i=i: fetch(i) for i in range(20)], limit=5)
    assert results == [i * 2 for i in range(20)]
    assert peak <= 5
    print("peak concurrency:", peak)


asyncio.run(main())
