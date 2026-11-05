"""pytest の共通テンプレート（conftest.py に配置）: 一時 DB・API クライアント・時刻固定・外部通信の遮断。FastAPI/Flask などに合わせて client を差し替える。"""
from __future__ import annotations

import socket
import sqlite3
from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path

import pytest


@pytest.fixture()
def db(tmp_path: Path) -> Iterator[sqlite3.Connection]:
    """テストごとに空の SQLite を作る（外部キー有効）。本番が PostgreSQL ならテスト用の別 DB／トランザクション巻き戻しに置き換える。"""
    conn = sqlite3.connect(tmp_path / "test.db")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
    finally:
        conn.close()


@pytest.fixture()
def frozen_now(monkeypatch: pytest.MonkeyPatch) -> datetime:
    """アプリ側が参照する now() を固定する。アプリ側は `clock.now()` のような差し替え可能な関数を経由すること。"""
    fixed = datetime(2026, 5, 1, 9, 0, tzinfo=timezone.utc)
    monkeypatch.setattr("time.time", lambda: fixed.timestamp())
    return fixed


@pytest.fixture(autouse=True)
def block_network(monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest) -> None:
    """ユニットテストが誤って外部へ通信しないよう遮断する。実通信が必要なテストには @pytest.mark.network を付ける。"""
    if request.node.get_closest_marker("network"):
        return

    def guard(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("テスト中の外部通信は禁止です（必要なら @pytest.mark.network）")

    monkeypatch.setattr(socket.socket, "connect", guard)


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "network: 実際のネットワーク通信を行うテスト")
