"""gcp_cloud_storage のテスト（ネットワークなし。バケット・クライアントはメモリ上の偽物）。"""
from __future__ import annotations

import datetime as dt
from typing import Any, Optional
from unittest import mock

import pytest
from google.api_core import exceptions as gexc

from gcp_cloud_storage import (
    MAX_V4_EXPIRATION,
    GcsError,
    GcsPreconditionError,
    delete_object,
    download_object,
    generate_signed_url,
    iter_objects,
    list_objects,
    object_exists,
    signing_identity_from_adc,
    upload_object,
)


class FakeBlob:
    def __init__(self, bucket: "FakeBucket", name: str) -> None:
        self.bucket, self.name = bucket, name
        self.metadata: Optional[dict[str, str]] = None
        self.cache_control: Optional[str] = None
        self.generation: Optional[int] = None
        self.size: Optional[int] = None
        self.content_type: Optional[str] = None
        self.updated: Optional[dt.datetime] = None
        self.signed_kwargs: dict[str, Any] = {}

    def upload_from_string(self, data: Any, content_type: str, if_generation_match: Optional[int], timeout: float) -> None:
        self.bucket.calls.append(("upload", if_generation_match))
        cur = self.bucket.objects.get(self.name)
        if if_generation_match is not None and if_generation_match != (cur["generation"] if cur else 0):
            raise gexc.PreconditionFailed("conditionNotMet")
        self.bucket.gen += 1
        raw = data.encode() if isinstance(data, str) else data
        self.bucket.objects[self.name] = {"data": raw, "generation": self.bucket.gen, "content_type": content_type, "metadata": self.metadata, "cache_control": self.cache_control}
        self.generation = self.bucket.gen

    def download_as_bytes(self, timeout: float) -> bytes:
        if self.name not in self.bucket.objects:
            raise gexc.NotFound("No such object")
        return self.bucket.objects[self.name]["data"]

    def exists(self) -> bool:
        return self.name in self.bucket.objects

    def delete(self, if_generation_match: Optional[int] = None) -> None:
        cur = self.bucket.objects.get(self.name)
        if cur is None:
            raise gexc.NotFound("No such object")
        if if_generation_match is not None and if_generation_match != cur["generation"]:
            raise gexc.PreconditionFailed("conditionNotMet")
        del self.bucket.objects[self.name]

    def generate_signed_url(self, **kwargs: Any) -> str:
        self.bucket.signed.append(kwargs)
        return f"https://storage.googleapis.com/{self.bucket.name}/{self.name}?X-Goog-Signature=x"


class FakeBucket:
    def __init__(self, name: str = "b") -> None:
        self.name = name
        self.objects: dict[str, dict[str, Any]] = {}
        self.gen = 1000
        self.calls: list[tuple[str, Any]] = []
        self.signed: list[dict[str, Any]] = []

    def blob(self, name: str) -> FakeBlob:
        return FakeBlob(self, name)


class FakeIterator:
    """google.api_core の HTTPIterator のうち pages と next_page_token だけを再現する。"""

    def __init__(self, blobs: list[FakeBlob], token: Optional[str]) -> None:
        self.pages = iter([iter(blobs)])
        self.next_page_token = token


class FakeClient:
    def __init__(self, bucket: FakeBucket) -> None:
        self.bucket = bucket
        self.calls: list[dict[str, Any]] = []

    def list_blobs(self, bucket_name: str, **kw: Any) -> FakeIterator:
        self.calls.append({"bucket": bucket_name, **kw})
        names = sorted(n for n in self.bucket.objects if n.startswith(kw.get("prefix") or ""))
        start = int(kw["page_token"]) if kw.get("page_token") else 0
        size = kw["page_size"]
        blobs = []
        for n in names[start : start + size]:
            b = FakeBlob(self.bucket, n)
            o = self.bucket.objects[n]
            b.size, b.generation, b.content_type = len(o["data"]), o["generation"], o["content_type"]
            b.updated = dt.datetime(2026, 11, 28, tzinfo=dt.timezone.utc)
            blobs.append(b)
        return FakeIterator(blobs, str(start + size) if start + size < len(names) else None)


def test_upload_defaults_to_no_overwrite() -> None:
    b = FakeBucket()
    g = upload_object(b, "a/1.json", '{"x":1}', content_type="application/json", cache_control="no-store", metadata={"owner": "t"})
    assert g == 1001
    assert b.calls == [("upload", 0)]
    assert b.objects["a/1.json"]["cache_control"] == "no-store"
    assert b.objects["a/1.json"]["metadata"] == {"owner": "t"}
    with pytest.raises(GcsPreconditionError):
        upload_object(b, "a/1.json", "{}", content_type="application/json")


def test_upload_overwrite_and_optimistic_lock() -> None:
    b = FakeBucket()
    g1 = upload_object(b, "k", b"v1", content_type="text/plain")
    upload_object(b, "k", b"v2", content_type="text/plain", overwrite=True)
    assert b.calls[-1] == ("upload", None)
    with pytest.raises(GcsPreconditionError):
        upload_object(b, "k", b"v3", content_type="text/plain", if_generation_match=g1)
    assert b.objects["k"]["data"] == b"v2"
    with pytest.raises(ValueError):
        upload_object(b, "", b"x", content_type="text/plain")
    with pytest.raises(ValueError):
        upload_object(b, "a\nb", b"x", content_type="text/plain")


def test_download_exists_delete() -> None:
    b = FakeBucket()
    assert download_object(b, "none") is None
    assert object_exists(b, "none") is False
    upload_object(b, "f", b"\x01\x02", content_type="application/octet-stream")
    assert download_object(b, "f") == b"\x01\x02"
    assert object_exists(b, "f") is True
    delete_object(b, "none")  # 冪等
    with pytest.raises(GcsPreconditionError):
        delete_object(b, "f", if_generation_match=1)
    delete_object(b, "f", if_generation_match=b.objects["f"]["generation"])
    assert "f" not in b.objects


def test_list_pages_and_iterate() -> None:
    b = FakeBucket()
    for n in ["r/1", "r/2", "r/3", "r/4", "r/5", "x/1"]:
        upload_object(b, n, n, content_type="text/plain")
    c = FakeClient(b)
    p1 = list_objects(c, "b", prefix="r/", page_size=2)
    assert c.calls[0] == {"bucket": "b", "prefix": "r/", "delimiter": None, "page_size": 2, "page_token": None}
    assert [i.name for i in p1.items] == ["r/1", "r/2"]
    assert p1.items[0].size == 3 and p1.items[0].content_type == "text/plain" and p1.items[0].generation is not None
    p3 = list_objects(c, "b", prefix="r/", page_size=2, page_token="4")
    assert [i.name for i in p3.items] == ["r/5"] and p3.next_page_token is None
    assert [o.name for o in iter_objects(c, "b", "r/", page_size=2)] == ["r/1", "r/2", "r/3", "r/4", "r/5"]
    assert len(list(iter_objects(c, "b", "r/", page_size=2, max_items=3))) == 3
    with pytest.raises(ValueError):
        list_objects(c, "b", page_size=0)


def test_signed_url_v4_with_iam_signing() -> None:
    b = FakeBucket()
    url = generate_signed_url(b, "u/a.png", method="PUT", content_type="image/png", expires_in=dt.timedelta(minutes=10), service_account_email="sa@p.iam.gserviceaccount.com", access_token="tok")
    assert url.startswith("https://storage.googleapis.com/b/u/a.png?")
    assert b.signed[0] == {"version": "v4", "expiration": dt.timedelta(minutes=10), "method": "PUT", "content_type": "image/png", "service_account_email": "sa@p.iam.gserviceaccount.com", "access_token": "tok"}
    generate_signed_url(b, "r.pdf", download_file_name='報告 "1".pdf')
    disp = b.signed[1]["response_disposition"]
    assert disp.startswith('attachment; filename="____1_.pdf"; filename*=UTF-8\'\'') and '"1"' not in disp
    with pytest.raises(ValueError):
        generate_signed_url(b, "x", expires_in=MAX_V4_EXPIRATION + dt.timedelta(seconds=1))
    with pytest.raises(ValueError):
        generate_signed_url(b, "x", service_account_email="sa@x")
    with pytest.raises(ValueError):
        generate_signed_url(b, "x", method="POST")
    generate_signed_url(b, "x", expires_in=MAX_V4_EXPIRATION)


def test_signing_identity_from_adc() -> None:
    creds = mock.Mock(service_account_email="run-sa@p.iam.gserviceaccount.com", token="ya29.x")
    with mock.patch("google.auth.default", return_value=(creds, "p")) as default:
        assert signing_identity_from_adc() == ("run-sa@p.iam.gserviceaccount.com", "ya29.x")
    creds.refresh.assert_called_once()
    assert default.call_args.kwargs["scopes"] == ["https://www.googleapis.com/auth/cloud-platform"]
    user_creds = mock.Mock(spec=["refresh", "token"], token="t")
    with mock.patch("google.auth.default", return_value=(user_creds, "p")), pytest.raises(GcsError):
        signing_identity_from_adc()
