"""scripts/catalog/lang-library/python のエッジケーステスト。"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "catalog", "lang-library", "python"))

from chunked import chunked  # noqa: E402
from parse_duration import format_duration, parse_duration  # noqa: E402
from retry_backoff import retry  # noqa: E402
from slugify import slugify  # noqa: E402
from token_bucket import TokenBucket  # noqa: E402
from ttl_cache import TTLCache  # noqa: E402


class RetryTests(unittest.TestCase):
    def test_attempts_one_does_not_retry(self):
        calls = []

        @retry(attempts=1, sleep=lambda s: calls.append(s))
        def fail():
            raise ValueError("x")

        with self.assertRaises(ValueError):
            fail()
        self.assertEqual(calls, [])

    def test_only_listed_exceptions_are_retried(self):
        n = {"c": 0}

        @retry(attempts=5, exceptions=(KeyError,), sleep=lambda s: None)
        def f():
            n["c"] += 1
            raise ValueError("not retried")

        with self.assertRaises(ValueError):
            f()
        self.assertEqual(n["c"], 1)

    def test_delay_grows_and_is_capped(self):
        sleeps = []

        @retry(attempts=6, base_delay=1, factor=2, max_delay=5, jitter=0, sleep=sleeps.append)
        def f():
            raise RuntimeError

        with self.assertRaises(RuntimeError):
            f()
        self.assertEqual(sleeps, [1, 2, 4, 5, 5])

    def test_keyboard_interrupt_is_not_swallowed(self):
        @retry(attempts=3, sleep=lambda s: None)
        def f():
            raise KeyboardInterrupt

        with self.assertRaises(KeyboardInterrupt):
            f()

    def test_invalid_attempts(self):
        with self.assertRaises(ValueError):
            retry(attempts=0)

    def test_preserves_metadata(self):
        @retry()
        def named():
            """doc"""

        self.assertEqual(named.__name__, "named")
        self.assertEqual(named.__doc__, "doc")


class SlugifyTests(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(slugify(""), "")
        self.assertEqual(slugify("---"), "")
        self.assertEqual(slugify("  Hello   World  "), "hello-world")
        self.assertEqual(slugify("Ünïcödé"), "unicode")

    def test_non_latin_dropped_without_allow_unicode(self):
        self.assertEqual(slugify("日本語"), "")

    def test_separator(self):
        self.assertEqual(slugify("a b c", separator="_"), "a_b_c")

    def test_max_length(self):
        self.assertEqual(slugify("a very long title", max_length=11), "a-very-long")
        self.assertEqual(slugify("ab-cd-ef", max_length=5), "ab-cd")
        self.assertEqual(slugify("abcdefghij", max_length=4), "abcd")
        self.assertEqual(slugify("abc def", max_length=3), "abc")


class TTLCacheTests(unittest.TestCase):
    def make(self, **kw):
        self.now = [0.0]
        return TTLCache(clock=lambda: self.now[0], **kw)

    def test_expiry_and_lru(self):
        c = self.make(max_size=2, ttl=10)
        c.set("a", 1)
        c.set("b", 2)
        self.assertEqual(c.get("a"), 1)  # a を最近使用に
        c.set("c", 3)  # b が追い出される
        self.assertIsNone(c.get("b"))
        self.assertEqual(c.get("a"), 1)
        self.now[0] = 10
        self.assertIsNone(c.get("a"))

    def test_per_key_ttl_and_len(self):
        c = self.make(max_size=5, ttl=100)
        c.set("short", 1, ttl=1)
        c.set("long", 2)
        self.now[0] = 2
        self.assertEqual(len(c), 1)

    def test_invalid_size(self):
        with self.assertRaises(ValueError):
            TTLCache(max_size=0)


class TokenBucketTests(unittest.TestCase):
    def test_refill_is_capped_at_capacity(self):
        now = [0.0]
        b = TokenBucket(rate=10, capacity=3, clock=lambda: now[0])
        for _ in range(3):
            self.assertTrue(b.try_acquire())
        now[0] = 100
        self.assertTrue(b.try_acquire(3))
        self.assertFalse(b.try_acquire())

    def test_rejects_impossible_requests(self):
        b = TokenBucket(rate=1, capacity=2)
        with self.assertRaises(ValueError):
            b.try_acquire(3)
        with self.assertRaises(ValueError):
            b.wait_time(0)

    def test_failed_acquire_does_not_consume(self):
        now = [0.0]
        b = TokenBucket(rate=1, capacity=2, clock=lambda: now[0])
        self.assertTrue(b.try_acquire(2))
        self.assertFalse(b.try_acquire(2))  # 失敗しても残りトークンは減らない
        now[0] = 1.0
        self.assertTrue(b.try_acquire(1))


class ChunkedTests(unittest.TestCase):
    def test_invalid_size_raises_immediately(self):
        with self.assertRaises(ValueError):
            chunked([1, 2], 0)

    def test_lazy_and_exact(self):
        self.assertEqual(list(chunked(iter(range(6)), 3)), [[0, 1, 2], [3, 4, 5]])
        self.assertEqual(list(chunked([1], 5)), [[1]])


class DurationTests(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(parse_duration("1h 30m"), 5400)
        self.assertEqual(parse_duration("1.5h"), 5400)
        self.assertEqual(parse_duration("1D2H"), 93600)

    def test_invalid(self):
        for bad in ("", "5", "-5s", "1x", "1h junk", "h1"):
            with self.assertRaises(ValueError, msg=bad):
                parse_duration(bad)

    def test_format_roundtrip(self):
        for s in (1, 59, 60, 3661, 86400, 90061):
            self.assertEqual(parse_duration(format_duration(s)), s)
        self.assertEqual(format_duration(-3), "0s")


if __name__ == "__main__":
    unittest.main()
