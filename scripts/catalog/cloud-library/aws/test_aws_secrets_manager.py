"""aws_secrets_manager のテスト。キャッシュの振る舞いは botocore の Stubber、同時取得の重複排除は遅い偽の client で確かめる。"""
from __future__ import annotations

import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import boto3
import pytest
from botocore.exceptions import ClientError
from botocore.stub import Stubber

from aws_secrets_manager import SecretCache, SecretNotFoundError, create_secrets_manager_client

DB = json.dumps({"username": "app", "password": "p@ss", "port": 5432})


@pytest.fixture()
def client():
    # テスト用のダミー資格情報（Stubber が応答するので送信はされない）
    return boto3.client("secretsmanager", region_name="ap-northeast-1", aws_access_key_id="AKIDTESTONLY", aws_secret_access_key="test-only-secret")


def ok(secret: str = DB) -> dict[str, Any]:
    return {"ARN": "arn:aws:secretsmanager:ap-northeast-1:123456789012:secret:db-AbCdEf", "Name": "db", "VersionId": "v1" * 16, "SecretString": secret}


def test_TTL_の間は呼ばず_期限切れと_invalidate_で取り直す(client):
    now = [0.0]
    cache = SecretCache(client, ttl_seconds=10, clock=lambda: now[0])
    with Stubber(client) as st:
        for _ in range(3):
            st.add_response("get_secret_value", ok(), {"SecretId": "db"})
        assert cache.get_field("db", "username") == "app"
        assert cache.get_field("db", "port") == "5432"
        now[0] = 11
        cache.get_string("db")
        cache.invalidate("db")
        cache.get_string("db")
        st.assert_no_pending_responses()


def test_versionStage_ごとに別に持つ(client):
    cache = SecretCache(client)
    with Stubber(client) as st:
        st.add_response("get_secret_value", ok(), {"SecretId": "db"})
        st.add_response("get_secret_value", ok(), {"SecretId": "db", "VersionStage": "AWSPREVIOUS"})
        cache.get_string("db")
        cache.get_string("db", version_stage="AWSPREVIOUS")
        cache.get_string("db")
        st.assert_no_pending_responses()


def test_見つからない_JSON_でない_項目なし(client):
    cache = SecretCache(client)
    with Stubber(client) as st:
        st.add_client_error("get_secret_value", service_error_code="ResourceNotFoundException", http_status_code=400)
        st.add_response("get_secret_value", ok("not-json-secret-value"), {"SecretId": "plain"})
        with pytest.raises(SecretNotFoundError):
            cache.get_string("none")
        with pytest.raises(ValueError) as ei:
            cache.get_json("plain")
        assert "not-json-secret-value" not in str(ei.value)
    cache2 = SecretCache(client)
    with Stubber(client) as st:
        st.add_response("get_secret_value", ok(), {"SecretId": "db"})
        with pytest.raises(KeyError, match="host"):
            cache2.get_field("db", "host")


def test_バイナリの秘密(client):
    cache = SecretCache(client)
    with Stubber(client) as st:
        st.add_response("get_secret_value", {"Name": "cert", "SecretBinary": b"-----BEGIN-----"}, {"SecretId": "cert"})
        assert cache.get_binary("cert") == b"-----BEGIN-----"
        assert cache.get_string("cert") == "-----BEGIN-----"


def test_stale_if_error_は期限切れの値を返し_既定では投げる(client, caplog):
    now = [0.0]
    stale = SecretCache(client, ttl_seconds=1, stale_if_error=True, clock=lambda: now[0])
    strict = SecretCache(client, ttl_seconds=1, clock=lambda: now[0])
    with Stubber(client) as st:
        st.add_response("get_secret_value", ok(), {"SecretId": "db"})
        st.add_response("get_secret_value", ok(), {"SecretId": "db"})
        st.add_client_error("get_secret_value", service_error_code="ThrottlingException", http_status_code=400)
        st.add_client_error("get_secret_value", service_error_code="ThrottlingException", http_status_code=400)
        stale.get_string("db")
        strict.get_string("db")
        now[0] = 5
        assert stale.get_field("db", "username") == "app"
        assert "ThrottlingException" in caplog.text and "p@ss" not in caplog.text
        with pytest.raises(ClientError):
            strict.get_string("db")


class _SlowClient:
    def __init__(self) -> None:
        self.calls = 0
        self.lock = threading.Lock()

    def get_secret_value(self, **kw: Any) -> dict[str, Any]:
        with self.lock:
            self.calls += 1
        time.sleep(0.05)
        return ok()


def test_同時の取得は_1_回にまとめる():
    c = _SlowClient()
    cache = SecretCache(c)
    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(lambda _: cache.get_field("db", "password"), range(8)))
    assert results == ["p@ss"] * 8
    assert c.calls == 1


def test_create_client_はリージョンが必要(monkeypatch):
    monkeypatch.delenv("AWS_REGION", raising=False)
    with pytest.raises(ValueError):
        create_secrets_manager_client()
    assert create_secrets_manager_client("ap-northeast-1").meta.region_name == "ap-northeast-1"
