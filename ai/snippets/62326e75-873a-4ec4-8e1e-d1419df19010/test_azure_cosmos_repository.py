import copy
import itertools
from typing import Any

import pytest
from azure.core import MatchConditions
from azure.core.paging import ItemPaged
from azure.cosmos.exceptions import (
    CosmosAccessConditionFailedError,
    CosmosHttpResponseError,
    CosmosResourceExistsError,
    CosmosResourceNotFoundError,
)

from azure_cosmos_repository import (
    CosmosRepository,
    ItemAlreadyExistsError,
    PreconditionFailedError,
    create_cosmos_client,
)


class FakeContainer:
    """ContainerProxy の構造的な偽物。キーは (id, pk)。ETag は書き込みごとに変わる。"""

    def __init__(self) -> None:
        self.items: dict[tuple[str, Any], dict[str, Any]] = {}
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self._seq = itertools.count(1)
        self.before_replace = None  # 競合を差し込むフック

    def _save(self, body: dict[str, Any]) -> dict[str, Any]:
        doc = {**body, "_etag": f'"{next(self._seq)}"'}
        self.items[(doc["id"], doc["pk"])] = doc
        return copy.deepcopy(doc)

    def _check(self, key, etag, match_condition):
        if match_condition == MatchConditions.IfNotModified and self.items[key]["_etag"] != etag:
            raise CosmosAccessConditionFailedError(status_code=412, message="Precondition Failed")

    def read_item(self, item, partition_key):
        if (item, partition_key) not in self.items:
            raise CosmosResourceNotFoundError(status_code=404, message="NotFound")
        return copy.deepcopy(self.items[(item, partition_key)])

    def create_item(self, body):
        if (body["id"], body["pk"]) in self.items:
            raise CosmosResourceExistsError(status_code=409, message="Conflict")
        return self._save(body)

    def upsert_item(self, body):
        return self._save(body)

    def replace_item(self, item, body, etag=None, match_condition=None):
        self.calls.append(("replace", {"etag": etag, "match_condition": match_condition}))
        if self.before_replace:
            hook, self.before_replace = self.before_replace, None
            hook()
        key = (item, body["pk"])
        self._check(key, etag, match_condition)
        return self._save(body)

    def patch_item(self, item, partition_key, patch_operations, **kwargs):
        self.calls.append(("patch", kwargs))
        key = (item, partition_key)
        if key not in self.items:
            raise CosmosResourceNotFoundError(status_code=404, message="NotFound")
        if kwargs.get("filter_predicate") == "from c where c.status = 'open'" and self.items[key].get("status") != "open":
            raise CosmosHttpResponseError(status_code=412, message="Precondition Failed")
        doc = dict(self.items[key])
        for op in patch_operations:
            field = op["path"].lstrip("/")
            doc[field] = doc.get(field, 0) + op["value"] if op["op"] == "incr" else op["value"]
        return self._save(doc)

    def delete_item(self, item, partition_key, **kwargs):
        key = (item, partition_key)
        if key not in self.items:
            raise CosmosResourceNotFoundError(status_code=404, message="NotFound")
        self._check(key, kwargs.get("etag"), kwargs.get("match_condition"))
        del self.items[key]

    def query_items(self, **kwargs):
        self.calls.append(("query", kwargs))
        rows = sorted(self.items.values(), key=lambda d: d["id"])
        size = kwargs.get("max_item_count") or 1000

        def get_next(token):
            start = int(token or 0)
            return start, rows[start : start + size]

        def extract(resp):
            start, chunk = resp
            nxt = start + len(chunk)
            return (str(nxt) if nxt < len(rows) else None), iter(chunk)

        return ItemPaged(get_next, extract)


@pytest.fixture()
def repo_and_container():
    c = FakeContainer()
    return CosmosRepository(c), c  # type: ignore[arg-type]


def test_get_returns_none_on_404(repo_and_container):
    repo, _ = repo_and_container
    assert repo.get("missing", "t1") is None


def test_create_conflict_raises(repo_and_container):
    repo, _ = repo_and_container
    repo.create({"id": "a", "pk": "t1", "name": "x"})
    with pytest.raises(ItemAlreadyExistsError):
        repo.create({"id": "a", "pk": "t1"})
    with pytest.raises(ValueError):
        repo.create({"id": "a/b", "pk": "t1"})


def test_replace_uses_etag_and_maps_412(repo_and_container):
    repo, c = repo_and_container
    first = repo.create({"id": "a", "pk": "t1", "v": 1})
    second = repo.replace({**first, "v": 2})
    assert c.calls[-1] == ("replace", {"etag": first["_etag"], "match_condition": MatchConditions.IfNotModified})
    with pytest.raises(PreconditionFailedError):
        repo.replace({**first, "v": 3})  # 古い ETag
    assert repo.get("a", "t1")["v"] == 2 and second["_etag"] != first["_etag"]
    with pytest.raises(ValueError):
        repo.replace({"id": "a", "pk": "t1"})


def test_update_rereads_and_retries_on_conflict(repo_and_container):
    repo, c = repo_and_container
    repo.create({"id": "a", "pk": "t1", "count": 0})
    # 1 回目の replace の直前に他のプロセスが書き込む
    c.before_replace = lambda: c.upsert_item({**c.items[("a", "t1")], "count": 10})
    calls = []

    def inc(doc):
        calls.append(doc["count"])
        doc["count"] += 1
        return doc

    result = repo.update("a", "t1", inc)
    assert calls == [0, 10] and result["count"] == 11
    assert repo.update("missing", "t1", inc) is None


def test_update_gives_up_after_max_attempts(repo_and_container):
    repo, c = repo_and_container
    repo.create({"id": "a", "pk": "t1", "count": 0})

    def always_conflict(doc):
        c.upsert_item({**c.items[("a", "t1")]})  # 読んだ直後に ETag が変わる
        return doc

    with pytest.raises(PreconditionFailedError, match="2 回"):
        repo.update("a", "t1", always_conflict, max_attempts=2)


def test_patch_and_filter_predicate(repo_and_container):
    repo, c = repo_and_container
    repo.create({"id": "a", "pk": "t1", "count": 1, "status": "open"})
    assert repo.patch("a", "t1", [{"op": "incr", "path": "/count", "value": 2}])["count"] == 3
    assert repo.patch("nope", "t1", [{"op": "set", "path": "/x", "value": 1}]) is None
    repo.patch("a", "t1", [{"op": "set", "path": "/status", "value": "closed"}])
    with pytest.raises(PreconditionFailedError):
        repo.patch("a", "t1", [{"op": "set", "path": "/x", "value": 1}], filter_predicate="from c where c.status = 'open'")
    with pytest.raises(ValueError):
        repo.patch("a", "t1", [])


def test_delete_is_idempotent_and_honours_etag(repo_and_container):
    repo, _ = repo_and_container
    doc = repo.create({"id": "a", "pk": "t1"})
    repo.upsert({**doc, "v": 2})
    with pytest.raises(PreconditionFailedError):
        repo.delete("a", "t1", etag=doc["_etag"])
    assert repo.delete("a", "t1") is True
    assert repo.delete("a", "t1") is False


def test_query_builds_parameters_and_omits_none_partition_key(repo_and_container):
    repo, c = repo_and_container
    for i in range(3):
        repo.create({"id": f"i{i}", "pk": "t1"})
    rows = list(repo.query("SELECT * FROM c WHERE c.pk = @pk", {"pk": "t1"}))
    assert [r["id"] for r in rows] == ["i0", "i1", "i2"]
    kwargs = c.calls[-1][1]
    assert kwargs["parameters"] == [{"name": "@pk", "value": "t1"}] and "partition_key" not in kwargs
    list(repo.query("SELECT * FROM c", partition_key="t1"))
    assert c.calls[-1][1]["partition_key"] == "t1"


def test_query_page_follows_continuation_token(repo_and_container):
    repo, _ = repo_and_container
    for i in range(5):
        repo.create({"id": f"i{i}", "pk": "t1"})
    p1 = repo.query_page("SELECT * FROM c", page_size=2)
    p2 = repo.query_page("SELECT * FROM c", page_size=2, continuation_token=p1.continuation_token)
    p3 = repo.query_page("SELECT * FROM c", page_size=2, continuation_token=p2.continuation_token)
    assert [[d["id"] for d in p.items] for p in (p1, p2, p3)] == [["i0", "i1"], ["i2", "i3"], ["i4"]]
    assert p3.continuation_token is None


def test_create_client_requires_https():
    with pytest.raises(ValueError):
        create_cosmos_client("http://localhost:8081", credential=object())  # type: ignore[arg-type]
