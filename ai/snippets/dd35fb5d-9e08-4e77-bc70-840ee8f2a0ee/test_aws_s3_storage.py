"""aws_s3_storage のテスト。botocore の Stubber で SDK の本物の入出力の形を確かめる（ネットワークなし）。"""
from __future__ import annotations

import io
from urllib.parse import parse_qs, quote, unquote, urlparse

import boto3
import pytest
from botocore.config import Config
from botocore.response import StreamingBody
from botocore.stub import ANY, Stubber

from aws_s3_storage import S3_PRESIGN_MAX_SECONDS, S3ObjectExistsError, S3Storage, create_s3_client


@pytest.fixture()
def client():
    # テスト用のダミー資格情報（署名付き URL をオフラインで作るためだけ。実在のキーではない）。
    # create_s3_client と同じく s3v4 を指定する（指定しないと署名付き URL が旧方式の SigV2 で作られることがある）
    return boto3.client(
        "s3", region_name="ap-northeast-1", aws_access_key_id="AKIDTESTONLY", aws_secret_access_key="test-only-secret",
        config=Config(signature_version="s3v4"),
    )


def _body(data: bytes) -> StreamingBody:
    return StreamingBody(io.BytesIO(data), len(data))


def test_put_と_get(client):
    s = S3Storage(client, "bkt")
    with Stubber(client) as st:
        st.add_response(
            "put_object", {"ETag": '"e1"'},
            {"Bucket": "bkt", "Key": "a.json", "Body": b'{"x":1}', "ContentType": "application/json", "Metadata": {"owner": "u1"}},
        )
        st.add_response(
            "get_object", {"Body": _body(b'{"x":1}'), "ContentLength": 7, "ContentType": "application/json", "Metadata": {"owner": "u1"}},
            {"Bucket": "bkt", "Key": "a.json"},
        )
        assert s.put("a.json", '{"x":1}', content_type="application/json", metadata={"owner": "u1"}) == {"etag": '"e1"', "version_id": None}
        got = s.get("a.json")
        st.assert_no_pending_responses()
    assert got is not None and got.body == b'{"x":1}' and got.metadata == {"owner": "u1"} and got.size == 7


def test_上書き禁止は_IfNoneMatch_で_412_を独自エラーにする(client):
    s = S3Storage(client, "bkt")
    with Stubber(client) as st:
        st.add_response("put_object", {"ETag": '"e1"'}, {"Bucket": "bkt", "Key": "k", "Body": ANY, "ContentType": ANY, "IfNoneMatch": "*"})
        st.add_client_error("put_object", service_error_code="PreconditionFailed", http_status_code=412, expected_params={"Bucket": "bkt", "Key": "k", "Body": ANY, "ContentType": ANY, "IfNoneMatch": "*"})
        s.put("k", b"v1", overwrite=False)
        with pytest.raises(S3ObjectExistsError):
            s.put("k", b"v2", overwrite=False)


def test_無いキーは_None_他のエラーは投げる(client):
    s = S3Storage(client, "bkt")
    with Stubber(client) as st:
        st.add_client_error("get_object", service_error_code="NoSuchKey", http_status_code=404)
        st.add_client_error("head_object", service_error_code="404", http_status_code=404)
        st.add_response("head_object", {"ContentLength": 3, "ETag": '"x"'}, {"Bucket": "bkt", "Key": "k"})
        st.add_client_error("head_object", service_error_code="403", http_status_code=403)
        assert s.get("none") is None
        assert s.exists("none") is False
        info = s.head("k")
        assert info is not None and info.size == 3
        with pytest.raises(Exception) as ei:
            s.head("k")
        assert "403" in str(ei.value)


def test_不正なキーは送信前に拒否する(client):
    s = S3Storage(client, "bkt")
    with Stubber(client):  # 応答を積んでいないので、送信されれば失敗する
        with pytest.raises(ValueError):
            s.put("", b"x")
        with pytest.raises(ValueError):
            s.get("/abs")


def test_list_は継続トークンを辿る(client):
    s = S3Storage(client, "bkt")
    with Stubber(client) as st:
        st.add_response(
            "list_objects_v2",
            {"Contents": [{"Key": "logs/0.txt", "Size": 1}, {"Key": "logs/1.txt", "Size": 2}], "IsTruncated": True, "NextContinuationToken": "t1"},
            {"Bucket": "bkt", "Prefix": "logs/", "MaxKeys": 2},
        )
        st.add_response(
            "list_objects_v2", {"Contents": [{"Key": "logs/2.txt", "Size": 3}], "IsTruncated": False},
            {"Bucket": "bkt", "Prefix": "logs/", "MaxKeys": 2, "ContinuationToken": "t1"},
        )
        keys = [o.key for o in s.list("logs/", page_size=2)]
        st.assert_no_pending_responses()
    assert keys == ["logs/0.txt", "logs/1.txt", "logs/2.txt"]


def test_delete(client):
    s = S3Storage(client, "bkt")
    with Stubber(client) as st:
        st.add_response("delete_object", {}, {"Bucket": "bkt", "Key": "k"})
        s.delete("k")
        st.assert_no_pending_responses()


def test_署名付き_GET_は有効期限と保存名を含む(client):
    url = urlparse(S3Storage(client, "bkt").presign_get("dir/レポート.pdf", 600, download_name="報告書.pdf"))
    q = parse_qs(url.query)
    assert url.hostname == "bkt.s3.amazonaws.com" or url.hostname.startswith("bkt.s3.")
    assert unquote(url.path) == "/dir/レポート.pdf"
    assert q["X-Amz-Expires"] == ["600"]
    assert q["X-Amz-Algorithm"] == ["AWS4-HMAC-SHA256"]
    assert q["response-content-disposition"] == [f"attachment; filename*=UTF-8''{quote('報告書.pdf', safe='')}"]


def test_署名付き_PUT_と有効期限の上限(client):
    s = S3Storage(client, "bkt")
    q = parse_qs(urlparse(s.presign_put("up/a.png", "image/png", 300)).query)
    assert q["X-Amz-Expires"] == ["300"]
    assert "content-type" in q["X-Amz-SignedHeaders"][0].split(";")
    with pytest.raises(ValueError):
        s.presign_get("k", S3_PRESIGN_MAX_SECONDS + 1)
    with pytest.raises(ValueError):
        s.presign_put("k", "text/plain", 0)


def test_create_s3_client_はリージョンが必要(monkeypatch):
    monkeypatch.delenv("AWS_REGION", raising=False)
    with pytest.raises(ValueError):
        create_s3_client()
    assert create_s3_client("us-west-2").meta.region_name == "us-west-2"
