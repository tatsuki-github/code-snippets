import base64
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import pytest
from azure.core.exceptions import ResourceExistsError, ResourceNotFoundError
from azure.core.paging import ItemPaged
from azure.storage.blob import UserDelegationKey

from azure_blob_storage import BlobAlreadyExistsError, BlobStore, create_blob_service_client

NOW = datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc)


class FakeBlob:
    def __init__(self, store: dict, name: str) -> None:
        self.store, self.name = store, name
        self.url = f"https://acct.blob.core.windows.net/files/{name.replace(' ', '%20')}"

    def upload_blob(self, data, overwrite=False, content_settings=None, metadata=None):
        if self.name in self.store and not overwrite:
            raise ResourceExistsError("BlobAlreadyExists")
        body = data.encode() if isinstance(data, str) else data
        self.store[self.name] = SimpleNamespace(
            name=self.name, size=len(body), data=body, etag=f"etag-{len(self.store)}",
            content_settings=content_settings, metadata=metadata, last_modified=NOW,
        )
        return {"etag": self.store[self.name].etag}

    def download_blob(self):
        if self.name not in self.store:
            raise ResourceNotFoundError("BlobNotFound")
        return SimpleNamespace(readall=lambda: self.store[self.name].data)

    def exists(self):
        return self.name in self.store


class FakeContainer:
    def __init__(self) -> None:
        self.store: dict = {}
        self.list_calls: list = []

    def get_blob_client(self, name):
        return FakeBlob(self.store, name)

    def delete_blob(self, name, delete_snapshots=None):
        assert delete_snapshots == "include"
        if name not in self.store:
            raise ResourceNotFoundError("BlobNotFound")
        del self.store[name]

    def list_blobs(self, name_starts_with=None, results_per_page=None):
        self.list_calls.append((name_starts_with, results_per_page))
        rows = [b for n, b in sorted(self.store.items()) if n.startswith(name_starts_with or "")]
        size = results_per_page or 5000

        def get_next(token):
            start = int(token or 0)
            return start, rows[start : start + size]

        def extract(resp):
            start, chunk = resp
            nxt = start + len(chunk)
            return (str(nxt) if nxt < len(rows) else None), iter(chunk)

        return ItemPaged(get_next, extract)


class FakeService:
    account_name = "acct"

    def __init__(self) -> None:
        self.container = FakeContainer()
        self.key_requests: list = []

    def get_container_client(self, name):
        assert name == "files"
        return self.container

    def get_user_delegation_key(self, key_start_time, key_expiry_time):
        self.key_requests.append((key_start_time, key_expiry_time))
        k = UserDelegationKey()
        k.signed_oid, k.signed_tid = "oid-1", "tid-1"
        k.signed_start = key_start_time.strftime("%Y-%m-%dT%H:%M:%SZ")
        k.signed_expiry = key_expiry_time.strftime("%Y-%m-%dT%H:%M:%SZ")
        k.signed_service, k.signed_version = "b", "2025-01-05"
        k.value = base64.b64encode(b"0" * 32).decode()
        return k


@pytest.fixture()
def env():
    clock = [NOW]
    svc = FakeService()
    return BlobStore(svc, "files", now=lambda: clock[0]), svc, clock  # type: ignore[arg-type]


def test_upload_does_not_overwrite_by_default(env):
    store, svc, _ = env
    assert store.upload("a.json", b"{}", content_type="application/json").startswith("etag-")
    assert svc.container.store["a.json"].content_settings.content_type == "application/json"
    with pytest.raises(BlobAlreadyExistsError):
        store.upload("a.json", b"{}")
    store.upload("a.json", "新しい", overwrite=True)
    assert store.download_text("a.json") == "新しい"


def test_download_exists_delete_handle_missing(env):
    store, _, _ = env
    assert store.download("none") is None and store.exists("none") is False
    store.upload("x", b"1")
    assert store.exists("x") and store.delete("x") is True and store.delete("x") is False


def test_list_page_by_prefix_with_continuation(env):
    store, svc, _ = env
    for n in ["logs/1", "logs/2", "logs/3", "other/1"]:
        store.upload(n, b"x", content_type="text/plain")
    p1 = store.list_page("logs/", page_size=2)
    p2 = store.list_page("logs/", page_size=2, continuation_token=p1.continuation_token)
    assert [e.name for e in p1.entries] == ["logs/1", "logs/2"] and p1.continuation_token
    assert [e.name for e in p2.entries] == ["logs/3"] and p2.continuation_token is None
    assert p1.entries[0].content_type == "text/plain" and p1.entries[0].size == 1
    assert svc.container.list_calls[0] == ("logs/", 2)
    assert list(store.iter_names("other/")) == ["other/1"]
    with pytest.raises(ValueError):
        store.list_page(page_size=0)


def test_user_delegation_sas_is_read_only_with_skew_and_cached_key(env):
    store, svc, clock = env
    url = store.generate_read_url("report 1.pdf", timedelta(minutes=15), download_as='re"port.pdf')
    parts = urlsplit(url)
    q = parse_qs(parts.query)
    assert parts.path == "/files/report%201.pdf"
    assert q["sp"] == ["r"] and q["skoid"] == ["oid-1"] and "sig" in q
    assert q["st"] == ["2026-11-28T11:55:00Z"] and q["se"] == ["2026-11-28T12:15:00Z"]
    assert q["rscd"] == ['attachment; filename="report.pdf"']
    assert "sv" in q and "AccountKey" not in url
    # 委任キーは使い回す
    clock[0] = NOW + timedelta(hours=1)
    store.generate_read_url("b", timedelta(minutes=5))
    assert len(svc.key_requests) == 1
    # キーの期限を超える SAS を求めたら取り直す（キーは最長 7 日）
    store.generate_read_url("b", timedelta(days=3))
    assert len(svc.key_requests) == 2
    start, expiry = svc.key_requests[1]
    assert expiry - start <= timedelta(days=7, minutes=5)


def test_write_sas_and_ttl_limits(env):
    store, _, _ = env
    q = parse_qs(urlsplit(store.generate_read_url("up.bin", write=True)).query)
    assert q["sp"] == ["cw"]
    with pytest.raises(ValueError):
        store.generate_read_url("x", timedelta(days=8))
    with pytest.raises(ValueError):
        store.generate_read_url("x", timedelta(0))


def test_account_name_validation():
    with pytest.raises(ValueError):
        create_blob_service_client("bad-name", credential=object())  # type: ignore[arg-type]
