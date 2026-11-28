"""ファイルの原子的な書き込みと、排他ロック（ロックファイル方式・古いロックの回収つき）。標準ライブラリのみ。"""
from __future__ import annotations

import contextlib
import os
import tempfile
import time
from collections.abc import Iterator
from pathlib import Path


def atomic_write(path: str | os.PathLike, data: str | bytes, *, encoding: str = "utf-8") -> None:
    """途中で落ちても「書きかけのファイル」が残らないように書く（同じフォルダの一時ファイル → fsync → os.replace）。"""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = data.encode(encoding) if isinstance(data, str) else data
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        if path.exists():
            os.chmod(tmp, path.stat().st_mode & 0o7777)  # 既存の権限を引き継ぐ
        os.replace(tmp, path)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(tmp)
        raise


class LockTimeout(Exception):
    pass


@contextlib.contextmanager
def file_lock(path: str | os.PathLike, *, timeout: float = 10.0, stale_after: float = 300.0, poll: float = 0.05) -> Iterator[None]:
    """path + '.lock' を排他的に作ってロックとする。stale_after 秒より古いロックは、落ちたプロセスの残骸として回収する。

    同じマシン上のプロセス間の排他用（NFS など一部の共有ファイルシステムでは保証されない）。
    """
    lock = Path(str(path) + ".lock")
    deadline = time.monotonic() + timeout
    while True:
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
            break
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime > stale_after:
                    lock.unlink()  # 古いロックを回収（再試行）
                    continue
            except FileNotFoundError:
                continue
            if time.monotonic() >= deadline:
                raise LockTimeout(f"ロックを取得できませんでした: {lock}")
            time.sleep(poll)
    try:
        yield
    finally:
        with contextlib.suppress(FileNotFoundError):
            lock.unlink()
