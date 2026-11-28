"""gcp_firestore_repository のテスト（ネットワークなし。Firestore はメモリ上の偽物）。

偽物は SDK のうちリポジトリが使う部分だけを持ち、トランザクションは本物の @firestore.transactional が
呼ぶ _begin / _commit / _rollback を再現する（競合時に Aborted を投げて再実行させる）。
"""
from __future__ import annotations

import datetime as dt
import functools
from dataclasses import dataclass
from types import SimpleNamespace
from typing import Any, Optional

import pytest
from google.api_core import exceptions as gexc
from google.cloud import firestore

from gcp_firestore_repository import (
    DocumentAlreadyExistsError,
    DocumentNotFoundError,
    FirestoreRepository,
    StaleDocumentError,
    _decode_cursor,
    _encode_cursor,
)

BASE = dt.datetime(2026, 11, 28, tzinfo=dt.timezone.utc)


class FakeDB:
    def __init__(self) -> None:
        self.rows: dict[str, dict[str, Any]] = {}
        self.clock = 0
        self.batch_sizes: list[int] = []
        self.conflict_once = False
        self.tx_attempts = 0

    def tick(self) -> dt.datetime:
        self.clock += 1
        return BASE + dt.timedelta(microseconds=self.clock)

    def write(self, path: str, data: dict[str, Any]) -> SimpleNamespace:
        t = self.tick()
        cur = self.rows.get(path)
        self.rows[path] = {"data": dict(data), "create_time": cur["create_time"] if cur else t, "update_time": t}
        return SimpleNamespace(update_time=t)

    def snap(self, doc_id: str, path: str) -> SimpleNamespace:
        row = self.rows.get(path)
        if row is None:
            return SimpleNamespace(id=doc_id, exists=False, to_dict=lambda: None, update_time=None, create_time=None, get=lambda f: None)
        data = dict(row["data"])
        return SimpleNamespace(id=doc_id, exists=True, to_dict=lambda: dict(data), update_time=row["update_time"], create_time=row["create_time"], get=lambda f: data.get(f))


class FakeRef:
    def __init__(self, db: FakeDB, col: str, doc_id: str) -> None:
        self.db, self.id, self.path = db, doc_id, f"{col}/{doc_id}"

    def get(self, transaction: Any = None) -> SimpleNamespace:
        if transaction is not None:
            transaction.reads[self.path] = self.db.rows.get(self.path, {}).get("update_time")
        return self.db.snap(self.id, self.path)

    def create(self, data: dict[str, Any]) -> SimpleNamespace:
        if self.path in self.db.rows:
            raise gexc.AlreadyExists("Document already exists")
        return self.db.write(self.path, data)

    def update(self, patch: dict[str, Any], option: Any = None) -> SimpleNamespace:
        row = self.db.rows.get(self.path)
        if row is None:
            raise gexc.NotFound("No document to update")
        want = getattr(option, "_last_update_time", None)
        if want is not None and want != row["update_time"]:
            raise gexc.FailedPrecondition("the stored version does not match the required base version")
        return self.db.write(self.path, {**row["data"], **patch})


class FakeQuery:
    def __init__(self, db: FakeDB, col: str, orders: list[tuple[str, str]], after: Optional[dict[str, Any]] = None, lim: Optional[int] = None) -> None:
        self.db, self.col, self.orders, self.after, self.lim = db, col, orders, after, lim

    def order_by(self, f: str, direction: str = "ASCENDING") -> "FakeQuery":
        return FakeQuery(self.db, self.col, [*self.orders, (f, direction)], self.after, self.lim)

    def start_after(self, values: dict[str, Any]) -> "FakeQuery":
        return FakeQuery(self.db, self.col, self.orders, values, self.lim)

    def limit(self, n: int) -> "FakeQuery":
        return FakeQuery(self.db, self.col, self.orders, self.after, n)

    def stream(self) -> list[SimpleNamespace]:
        prefix = f"{self.col}/"
        ids = [p[len(prefix):] for p in self.db.rows if p.startswith(prefix)]

        def key(doc_id: str) -> list[Any]:
            data = self.db.rows[prefix + doc_id]["data"]
            return [doc_id if f == "__name__" else data.get(f) for f, _ in self.orders]

        def cmp(a: list[Any], b: list[Any]) -> int:
            for (x, y, (_, d)) in zip(a, b, self.orders):
                s = 1 if d == "ASCENDING" else -1
                if x < y:
                    return -s
                if x > y:
                    return s
            return 0

        ids.sort(key=functools.cmp_to_key(lambda a, b: cmp(key(a), key(b))))
        if self.after is not None:
            bound = [self.after[f] for f, _ in self.orders]
            ids = [i for i in ids if cmp(key(i), bound) > 0]
        if self.lim is not None:
            ids = ids[: self.lim]
        return [self.db.snap(i, prefix + i) for i in ids]


class FakeCollection(FakeQuery):
    def __init__(self, db: FakeDB, col: str) -> None:
        super().__init__(db, col, [])

    def document(self, doc_id: str) -> FakeRef:
        return FakeRef(self.db, self.col, doc_id)


class FakeTransaction:
    """@firestore.transactional が使う内部メソッドを再現する。"""

    def __init__(self, db: FakeDB, max_attempts: int) -> None:
        self.db, self._max_attempts, self._read_only = db, max_attempts, False
        self._id: Optional[bytes] = None
        self.reads: dict[str, Any] = {}
        self.writes: list[tuple[FakeRef, dict[str, Any]]] = []
        self.rolled_back = 0

    def _clean_up(self) -> None:
        self.reads, self.writes, self._id = {}, [], None

    def _begin(self, retry_id: Optional[bytes] = None) -> None:
        self.db.tx_attempts += 1
        self._id = b"tx%d" % self.db.tx_attempts

    def set(self, ref: FakeRef, data: dict[str, Any], merge: bool = False) -> None:
        self.writes.append((ref, data))

    def _commit(self) -> list[Any]:
        if self.db.conflict_once:  # コミット直前に他のクライアントが書き込んだことにする
            self.db.conflict_once = False
            for p in self.reads:
                row = self.db.rows.get(p)
                self.db.write(p, {**(row["data"] if row else {}), "age": 100})
        if any(self.db.rows.get(p, {}).get("update_time") != t for p, t in self.reads.items()):
            raise gexc.Aborted("Transaction lock timeout")
        for ref, data in self.writes:
            self.db.write(ref.path, data)
        return []

    def _rollback(self) -> None:
        self.rolled_back += 1


class FakeBatch:
    def __init__(self, db: FakeDB) -> None:
        self.db, self.ops = db, []

    def set(self, ref: FakeRef, data: dict[str, Any], merge: bool = False) -> None:
        self.ops.append((ref, data))

    def commit(self) -> list[Any]:
        if len(self.ops) > 500:
            raise gexc.InvalidArgument("too many writes")
        self.db.batch_sizes.append(len(self.ops))
        return [self.db.write(r.path, d) for r, d in self.ops]


class FakeClient:
    write_option = staticmethod(firestore.Client.write_option)  # 本物の LastUpdateOption を作る

    def __init__(self) -> None:
        self.db = FakeDB()
        self.last_tx: Optional[FakeTransaction] = None

    def collection(self, path: str) -> FakeCollection:
        return FakeCollection(self.db, path)

    def transaction(self, max_attempts: int = 5) -> FakeTransaction:
        self.last_tx = FakeTransaction(self.db, max_attempts)
        return self.last_tx

    def batch(self) -> FakeBatch:
        return FakeBatch(self.db)


@dataclass(frozen=True)
class User:
    name: str
    age: int


def user_from_dict(d: dict[str, Any], doc_id: str) -> User:
    if not isinstance(d.get("name"), str) or not isinstance(d.get("age"), int):
        raise ValueError(f"users/{doc_id} の形が不正です")
    return User(name=d["name"], age=d["age"])


def make() -> tuple[FakeClient, FirestoreRepository[User]]:
    c = FakeClient()
    return c, FirestoreRepository(c, "users", from_dict=user_from_dict, to_dict=lambda u: {"name": u.name, "age": u.age})


def test_get_create() -> None:
    _, repo = make()
    assert repo.get("u1") is None
    t = repo.create("u1", User("A", 20))
    got = repo.get("u1")
    assert got is not None and got.data == User("A", 20) and got.update_time == t
    with pytest.raises(DocumentAlreadyExistsError):
        repo.create("u1", User("B", 1))
    for bad in ["", "a/b", "__x__", ".."]:
        with pytest.raises(ValueError):
            repo.ref(bad)


def test_from_dict_rejects_malformed() -> None:
    c, repo = make()
    c.db.write("users/bad", {"name": 1})
    with pytest.raises(ValueError, match="形が不正"):
        repo.get("bad")


def test_update_with_last_update_time() -> None:
    _, repo = make()
    repo.create("u1", User("A", 20))
    first = repo.get("u1")
    assert first is not None
    t2 = repo.update("u1", {"age": 21}, first.update_time)
    assert repo.get("u1").data.age == 21  # type: ignore[union-attr]
    with pytest.raises(StaleDocumentError):
        repo.update("u1", {"age": 99}, first.update_time)
    repo.update("u1", {"age": 22}, t2)
    with pytest.raises(DocumentNotFoundError):
        repo.update("none", {"age": 1}, t2)


def test_paging_by_document_id() -> None:
    _, repo = make()
    for i in ["e", "a", "d", "b", "c"]:
        repo.create(i, User(i, 1))
    p1 = repo.list_page(page_size=2)
    assert [x.id for x in p1.items] == ["a", "b"]
    p2 = repo.list_page(page_size=2, cursor=p1.next_cursor)
    assert [x.id for x in p2.items] == ["c", "d"]
    p3 = repo.list_page(page_size=2, cursor=p2.next_cursor)
    assert [x.id for x in p3.items] == ["e"] and p3.next_cursor is None
    assert repo.list_page(page_size=5).next_cursor is None


def test_paging_by_field_and_descending() -> None:
    _, repo = make()
    for i, age in [("a", 30), ("b", 20), ("c", 20), ("d", 10)]:
        repo.create(i, User(i, age))
    p1 = repo.list_page(order_by="age", page_size=2)
    assert [x.id for x in p1.items] == ["d", "b"]
    assert _decode_cursor(p1.next_cursor or "") == (20, "b")
    p2 = repo.list_page(order_by="age", page_size=2, cursor=p1.next_cursor)
    assert [x.id for x in p2.items] == ["c", "a"]
    assert [x.id for x in repo.list_page(order_by="age", descending=True, page_size=3).items] == ["a", "c", "b"]
    with pytest.raises(ValueError):
        repo.list_page(cursor="!!!")
    with pytest.raises(ValueError):
        repo.list_page(page_size=0)


def test_cursor_roundtrip_with_datetime() -> None:
    assert _decode_cursor(_encode_cursor(BASE, "x")) == (BASE, "x")
    with pytest.raises(TypeError):
        _encode_cursor({"a": 1}, "x")


def test_transaction_retries_on_conflict() -> None:
    c, repo = make()
    assert repo.mutate("c", lambda cur: User("counter", (cur.age if cur else 0) + 1)) == User("counter", 1)
    c.db.conflict_once = True
    seen: list[Optional[int]] = []

    def inc(cur: Optional[User]) -> User:
        seen.append(cur.age if cur else None)
        return User("counter", (cur.age if cur else 0) + 1)

    before = c.db.tx_attempts
    assert repo.mutate("c", inc) == User("counter", 101)
    assert seen == [1, 100]  # 1 回目は Aborted で捨てられ、最新値で再実行
    assert c.db.tx_attempts - before == 2
    assert repo.get("c").data.age == 101  # type: ignore[union-attr]
    assert repo.mutate("c", lambda cur: None) == User("counter", 101)


def test_transaction_rolls_back_on_error() -> None:
    c, repo = make()

    def boom(cur: Optional[User]) -> User:
        raise RuntimeError("業務エラー")

    with pytest.raises(RuntimeError):
        repo.mutate("x", boom)
    assert c.last_tx is not None and c.last_tx.rolled_back == 1
    assert repo.get("x") is None


def test_set_many_in_chunks_of_500() -> None:
    c, repo = make()
    items = [(f"u{i}", User(f"n{i}", i)) for i in range(1201)]
    assert repo.set_many(items) == 1201
    assert c.db.batch_sizes == [500, 500, 201]
    assert len(c.db.rows) == 1201
    with pytest.raises(ValueError):
        repo.set_many(items, chunk_size=501)
