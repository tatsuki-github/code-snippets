"""scripts/catalog/lang-library/python の追加部品（safe_zip・detect_encoding・async_limit・json_logging・atomic_file・wareki・mail_message・settings_env）のテスト。"""
import asyncio
import io
import json
import logging
import os
import sys
import tempfile
import threading
import time
import unittest
import zipfile
from datetime import date
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "catalog", "lang-library", "python"))

from async_limit import gather_limited  # noqa: E402
from atomic_file import LockTimeout, atomic_write, file_lock  # noqa: E402
from detect_encoding import decode_japanese, detect_encoding  # noqa: E402
from json_logging import request_id, setup_logging  # noqa: E402
from mail_message import build_message  # noqa: E402
from safe_zip import UnsafeZipError, safe_extract  # noqa: E402
from settings_env import Field, SettingsError, load_settings, redacted  # noqa: E402
from wareki import from_wareki, to_wareki  # noqa: E402


class SafeZipTests(unittest.TestCase):
    def make(self, d, entries, name="a.zip"):
        p = Path(d) / name
        with zipfile.ZipFile(p, "w") as zf:
            for n, data in entries:
                zf.writestr(n, data)
        return p

    def test_extracts_inside_dest_only(self):
        with tempfile.TemporaryDirectory() as d:
            z = self.make(d, [("a/b.txt", "x"), ("c.txt", "y")])
            out = safe_extract(z, Path(d) / "out")
            self.assertEqual(sorted(p.name for p in out), ["b.txt", "c.txt"])
            self.assertEqual((Path(d) / "out" / "a" / "b.txt").read_text(), "x")

    def test_rejects_traversal_and_absolute_without_writing_anything(self):
        for bad in ["../x.txt", "a/../../x.txt", "/etc/x", "C:/x", "..\\x.txt"]:
            with tempfile.TemporaryDirectory() as d:
                z = self.make(d, [("ok.txt", "1"), (bad, "2")])
                with self.assertRaises(UnsafeZipError, msg=bad):
                    safe_extract(z, Path(d) / "out")
                self.assertFalse((Path(d) / "out" / "ok.txt").exists(), "検査が通る前に書いてはいけない")
                self.assertFalse((Path(d) / "x.txt").exists())

    def test_rejects_symlink(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "s.zip"
            with zipfile.ZipFile(p, "w") as zf:
                info = zipfile.ZipInfo("link")
                info.external_attr = (0o120777 << 16)
                zf.writestr(info, "/etc/passwd")
            with self.assertRaises(UnsafeZipError):
                safe_extract(p, Path(d) / "out")

    def test_limits(self):
        with tempfile.TemporaryDirectory() as d:
            z = self.make(d, [(f"f{i}.txt", "x") for i in range(5)])
            with self.assertRaises(UnsafeZipError):
                safe_extract(z, Path(d) / "o1", max_files=4)
            with self.assertRaises(UnsafeZipError):
                safe_extract(z, Path(d) / "o2", max_total_bytes=4)
            bomb = Path(d) / "bomb.zip"
            with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as zf:
                zf.writestr("zeros.bin", b"\0" * 5_000_000)
            with self.assertRaises(UnsafeZipError):
                safe_extract(bomb, Path(d) / "o3")

    def test_cp932_names_are_repaired(self):
        # Windows の標準機能で作った ZIP は、UTF-8 フラグが無く、名前が cp932 のバイト列で入っている
        raw = "請求書.txt".encode("cp932")
        placeholder = b"X" * len(raw)
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "jp.zip"
            with zipfile.ZipFile(p, "w") as zf:
                zf.writestr(placeholder.decode(), "x")
            p.write_bytes(p.read_bytes().replace(placeholder, raw))  # ローカルヘッダーと中央ディレクトリの両方
            with zipfile.ZipFile(p) as zf:
                self.assertFalse(zf.infolist()[0].flag_bits & 0x800)
            out = safe_extract(p, Path(d) / "out")
            self.assertEqual(out[0].name, "請求書.txt")


class EncodingTests(unittest.TestCase):
    TEXT = "請求書一覧：山田商店、株式会社テスト 12,000円"

    def test_roundtrips(self):
        for enc, expected in [("utf-8", "utf-8"), ("cp932", "cp932"), ("euc_jp", "euc_jp"), ("utf-16", "utf-16")]:
            data = self.TEXT.encode(enc)
            self.assertEqual(detect_encoding(data), expected, enc)
            self.assertEqual(decode_japanese(data), self.TEXT, enc)

    def test_bom_ascii_and_iso2022(self):
        self.assertEqual(detect_encoding(b"\xef\xbb\xbfabc"), "utf-8-sig")
        self.assertEqual(decode_japanese(b"\xef\xbb\xbfabc"), "abc")
        self.assertEqual(detect_encoding(b"id,name\n1,abc"), "utf-8")
        self.assertEqual(decode_japanese("日本語".encode("iso2022_jp")), "日本語")

    def test_invalid_bytes_do_not_raise(self):
        self.assertIn("\ufffd", decode_japanese(b"\x82\xa0\xff\xff\x82"))
        self.assertEqual(decode_japanese(b""), "")


class AsyncLimitTests(unittest.TestCase):
    def test_limit_order_and_results(self):
        running = peak = 0

        async def work(i):
            nonlocal running, peak
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.01 * (5 - i % 5))
            running -= 1
            return i

        res = asyncio.run(gather_limited([lambda i=i: work(i) for i in range(15)], limit=4))
        self.assertEqual(res, list(range(15)))
        self.assertEqual(peak, 4)

    def test_retries_and_timeout(self):
        calls = []

        async def flaky():
            calls.append(1)
            if len(calls) < 3:
                raise RuntimeError("temp")
            return "ok"

        self.assertEqual(asyncio.run(gather_limited([flaky], retries=3, retry_delay=0.001)), ["ok"])
        self.assertEqual(len(calls), 3)

        async def slow():
            await asyncio.sleep(1)

        with self.assertRaises(asyncio.TimeoutError):
            asyncio.run(gather_limited([slow], timeout=0.01))

    def test_failure_cancels_others_unless_return_exceptions(self):
        finished = []

        async def ok():
            await asyncio.sleep(0.2)
            finished.append(1)

        async def bad():
            raise ValueError("x")

        with self.assertRaises(ValueError):
            asyncio.run(gather_limited([ok, bad], limit=2))
        self.assertEqual(finished, [])
        res = asyncio.run(gather_limited([bad, lambda: asyncio.sleep(0, "v")], return_exceptions=True))
        self.assertIsInstance(res[0], ValueError)
        self.assertEqual(res[1], "v")

    def test_bad_limit_and_empty(self):
        with self.assertRaises(ValueError):
            asyncio.run(gather_limited([], limit=0))
        self.assertEqual(asyncio.run(gather_limited([])), [])


class JsonLoggingTests(unittest.TestCase):
    def test_fields_japanese_secret_and_request_id(self):
        buf = io.StringIO()
        setup_logging("INFO", stream=buf)
        token = request_id.set("r-1")
        try:
            logging.getLogger("t").info("注文 %s 件", 3, extra={"order_id": 9, "Password": "hunter2"})
        finally:
            request_id.reset(token)
        raw = buf.getvalue()
        self.assertIn("注文 3 件", raw)  # \u エスケープされない
        data = json.loads(raw)
        self.assertEqual((data["level"], data["request_id"], data["order_id"], data["Password"]), ("INFO", "r-1", 9, "***"))
        self.assertNotIn("hunter2", raw)

    def test_exception_level_and_no_request_id(self):
        buf = io.StringIO()
        setup_logging("WARNING", stream=buf)
        log = logging.getLogger("t2")
        log.info("出ない")
        try:
            1 / 0
        except ZeroDivisionError:
            log.exception("失敗")
        lines = buf.getvalue().strip().splitlines()
        self.assertEqual(len(lines), 1)
        data = json.loads(lines[0])
        self.assertIn("ZeroDivisionError", data["exception"])
        self.assertNotIn("request_id", data)


class AtomicFileTests(unittest.TestCase):
    def test_atomic_write_replaces_and_leaves_no_temp(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sub" / "a.txt"
            atomic_write(p, "日本語")
            atomic_write(p, "更新")
            self.assertEqual(p.read_text(encoding="utf-8"), "更新")
            self.assertEqual([x.name for x in p.parent.iterdir()], ["a.txt"])

    def test_failure_keeps_old_content(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.txt"
            atomic_write(p, "old")
            with self.assertRaises(TypeError):
                atomic_write(p, 123)  # type: ignore[arg-type]
            self.assertEqual(p.read_text(), "old")
            self.assertEqual([x.name for x in Path(d).iterdir()], ["a.txt"])

    def test_lock_excludes_others_and_times_out(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "state"
            with file_lock(p):
                with self.assertRaises(LockTimeout):
                    with file_lock(p, timeout=0.1, poll=0.01):
                        pass
            self.assertFalse(Path(str(p) + ".lock").exists())
            with file_lock(p, timeout=0.1):
                pass

    def test_stale_lock_is_reclaimed(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "state"
            lock = Path(str(p) + ".lock")
            lock.write_text("999999")
            old = time.time() - 1000
            os.utime(lock, (old, old))
            with file_lock(p, timeout=0.5, stale_after=60):
                pass

    def test_threads_increment_without_loss(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "n"
            atomic_write(p, "0")

            def inc():
                for _ in range(10):
                    with file_lock(p, timeout=10, poll=0.001):
                        atomic_write(p, str(int(p.read_text()) + 1))

            ts = [threading.Thread(target=inc) for _ in range(4)]
            [t.start() for t in ts]
            [t.join() for t in ts]
            self.assertEqual(p.read_text(), "40")


class WarekiTests(unittest.TestCase):
    def test_boundaries(self):
        cases = {
            date(2019, 5, 1): "令和元年5月1日", date(2019, 4, 30): "平成31年4月30日", date(1989, 1, 8): "平成元年1月8日",
            date(1989, 1, 7): "昭和64年1月7日", date(1926, 12, 25): "昭和元年12月25日", date(1912, 7, 30): "大正元年7月30日",
            date(1868, 1, 25): "明治元年1月25日", date(2026, 4, 1): "令和8年4月1日",
        }
        for d, s in cases.items():
            self.assertEqual(to_wareki(d), s)
            self.assertEqual(from_wareki(s), d)

    def test_short_and_no_gannen(self):
        self.assertEqual(to_wareki(date(2026, 4, 1), short=True), "R8.4.1")
        self.assertEqual(to_wareki(date(2019, 5, 1), gannen=False), "令和1年5月1日")
        self.assertEqual(from_wareki("R8.4.1"), date(2026, 4, 1))
        self.assertEqual(from_wareki("令和８年４月１日"), date(2026, 4, 1))
        self.assertEqual(from_wareki("H元.1.8"), date(1989, 1, 8))

    def test_invalid(self):
        for s in ["令和1年4月30日", "平成31年5月1日", "令和2年2月30日", "昭和99年1月1日", "西暦2020年", "", "令和0年1月1日"]:
            with self.assertRaises(ValueError, msg=s):
                from_wareki(s)
        with self.assertRaises(ValueError):
            to_wareki(date(1800, 1, 1))


class MailTests(unittest.TestCase):
    def test_basic_japanese_message(self):
        m = build_message(subject="請求書のご送付", body="本文", sender="a@example.com", to=["b@example.co.jp", "c@example.co.jp"], cc=["d@example.com"], bcc=["secret@example.com"])
        self.assertEqual(m["Subject"], "請求書のご送付")
        self.assertEqual(m["To"], "b@example.co.jp, c@example.co.jp")
        self.assertIsNone(m["Bcc"])
        self.assertEqual(m.get_content().strip(), "本文")
        self.assertIn("utf-8", str(m.get_content_charset()))

    def test_html_alternative_and_attachment(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "請求書.pdf"
            f.write_bytes(b"%PDF-1.4 test")
            m = build_message(subject="s", body="t", sender="a@example.com", to=["b@example.com"], html="<p>h</p>", attachments=[f])
            self.assertEqual(m.get_content_type(), "multipart/mixed")
            parts = list(m.walk())
            self.assertTrue(any(p.get_content_type() == "text/html" for p in parts))
            att = [p for p in m.iter_attachments()][0]
            self.assertEqual(att.get_filename(), "請求書.pdf")
            self.assertEqual(att.get_content_type(), "application/pdf")

    def test_header_injection_and_empty_to(self):
        for kw in [{"subject": "a\r\nBcc: x@y.com"}, {"sender": "a@b.com\nX: y"}]:
            args = dict(subject="s", body="b", sender="a@example.com", to=["b@example.com"])
            args.update(kw)
            with self.assertRaises(ValueError):
                build_message(**args)
        with self.assertRaises(ValueError):
            build_message(subject="s", body="b", sender="a@example.com", to=["b@example.com\nBcc: x"])
        with self.assertRaises(ValueError):
            build_message(subject="s", body="b", sender="a@example.com", to=[])


class SettingsTests(unittest.TestCase):
    SPEC = {"database_url": Field(str, secret=True), "port": Field(int, 8000), "debug": Field(bool, False), "hosts": Field(list, []), "rate": Field(float, 1.5)}

    def test_types_defaults_prefix(self):
        cfg = load_settings(self.SPEC, {"APP_DATABASE_URL": "x", "APP_PORT": "9", "APP_DEBUG": "Yes", "APP_HOSTS": "a, b ,,c", "APP_RATE": "0.25"}, prefix="APP_")
        self.assertEqual(cfg, {"database_url": "x", "port": 9, "debug": True, "hosts": ["a", "b", "c"], "rate": 0.25})
        self.assertEqual(load_settings(self.SPEC, {"DATABASE_URL": "x"})["port"], 8000)

    def test_collects_all_problems(self):
        with self.assertRaises(SettingsError) as cm:
            load_settings(self.SPEC, {"PORT": "abc", "DEBUG": "maybe"})
        msg = str(cm.exception)
        self.assertIn("DATABASE_URL", msg)
        self.assertIn("PORT", msg)
        self.assertIn("DEBUG", msg)

    def test_empty_value_counts_as_unset_and_secrets_are_redacted(self):
        with self.assertRaises(SettingsError):
            load_settings(self.SPEC, {"DATABASE_URL": ""})
        cfg = load_settings(self.SPEC, {"DATABASE_URL": "postgres://u:p@h/db"})
        self.assertEqual(redacted(cfg, self.SPEC)["database_url"], "***")
        self.assertEqual(redacted(cfg, self.SPEC)["port"], 8000)


if __name__ == "__main__":
    unittest.main()
