# tests/test_users.py — pytest_template.py の fixture（db, frozen_now, block_network）を使うテストの例
import socket
import sqlite3

import pytest


def test_unique_email(db: sqlite3.Connection) -> None:
    db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE)")
    db.execute("INSERT INTO users (email) VALUES ('a@example.com')")
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("INSERT INTO users (email) VALUES ('a@example.com')")


def test_network_is_blocked() -> None:
    with pytest.raises(RuntimeError):
        socket.socket().connect(("example.com", 80))
