from ttl_cache import TTLCache

now = [0.0]
cache: TTLCache[str, int] = TTLCache(max_size=2, ttl=10, clock=lambda: now[0])
cache.set("a", 1)
cache.set("b", 2)
cache.set("c", 3)  # 最大件数超過で最も古い "a" が追い出される
assert cache.get("a") is None and cache.get("c") == 3
now[0] = 11  # 有効期限切れ
assert cache.get("b") is None and len(cache) == 0
print("ttl cache ok")
