"""AWS Secrets Manager の秘密を TTL つきでキャッシュして読む（boto3・公式 SDK 版・スレッドセーフ）。

資格情報は既定のチェーン（IAM ロール）。提供: get_secret_value の結果を TTL（既定 5 分）だけ保持・
同じ秘密の同時取得は秘密ごとのロックで 1 回の API 呼び出しにまとめる・JSON の秘密の取り出し・
ResourceNotFoundException → SecretNotFoundError・任意で取得失敗時に期限切れの値を使う。
ローテーション後も TTL 以内は古い値が返るので、認証エラー時に invalidate() して取り直す。値はログ・例外メッセージに出さない。
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Optional, Union

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

logger = logging.getLogger(__name__)


def create_secrets_manager_client(region: Optional[str] = None) -> Any:
    region = region or os.environ.get("AWS_REGION")
    if not region:
        raise ValueError("リージョンを引数か環境変数 AWS_REGION で指定してください")
    return boto3.client("secretsmanager", region_name=region, config=Config(retries={"mode": "standard"}))


class SecretNotFoundError(Exception):
    def __init__(self, secret_id: str) -> None:
        super().__init__(f"秘密 {secret_id} が見つかりません（名前・ARN・リージョン・削除予定を確認）")
        self.secret_id = secret_id


@dataclass
class _Entry:
    value: Union[str, bytes]
    version_id: Optional[str]
    expires_at: float


class SecretCache:
    """スレッド間で共有してよい TTL キャッシュ。client は boto3.client('secretsmanager')。"""

    def __init__(
        self, client: Any, *, ttl_seconds: float = 300.0, stale_if_error: bool = False, clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.client = client
        self.ttl = ttl_seconds
        self.stale_if_error = stale_if_error
        self._clock = clock
        self._cache: dict[tuple[str, str], _Entry] = {}
        self._locks: dict[tuple[str, str], threading.Lock] = {}
        self._guard = threading.Lock()

    def _lock_for(self, key: tuple[str, str]) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def _load(self, secret_id: str, version_stage: Optional[str]) -> _Entry:
        if not secret_id:
            raise ValueError("secret_id（名前か ARN）が必要です")
        key = (secret_id, version_stage or "AWSCURRENT")
        hit = self._cache.get(key)
        if hit and hit.expires_at > self._clock():
            return hit
        # 秘密ごとのロック: 同時に来た呼び出しは 1 つだけが取得し、残りはその結果を使う
        with self._lock_for(key):
            hit = self._cache.get(key)
            if hit and hit.expires_at > self._clock():
                return hit
            params: dict[str, str] = {"SecretId": secret_id}
            if version_stage:
                params["VersionStage"] = version_stage
            try:
                res = self.client.get_secret_value(**params)
            except ClientError as e:
                code = str(e.response.get("Error", {}).get("Code", ""))
                if code == "ResourceNotFoundException":
                    self._cache.pop(key, None)
                    raise SecretNotFoundError(secret_id) from None
                if self.stale_if_error and hit:
                    logger.warning("秘密 %s の取得に失敗したため、期限切れの値を使います: %s", secret_id, code)
                    return hit
                raise
            value = res.get("SecretString")
            if value is None:
                value = res.get("SecretBinary")
            if value is None:
                raise ValueError(f"秘密 {secret_id} に値がありません")
            entry = _Entry(value=value, version_id=res.get("VersionId"), expires_at=self._clock() + self.ttl)
            if self.ttl > 0:
                self._cache[key] = entry
            return entry

    def get_string(self, secret_id: str, *, version_stage: Optional[str] = None) -> str:
        """文字列の秘密。SecretBinary で保存されたものは UTF-8 として読む。"""
        v = self._load(secret_id, version_stage).value
        return v if isinstance(v, str) else v.decode("utf-8")

    def get_binary(self, secret_id: str, *, version_stage: Optional[str] = None) -> bytes:
        v = self._load(secret_id, version_stage).value
        return v.encode("utf-8") if isinstance(v, str) else v

    def get_json(self, secret_id: str, *, version_stage: Optional[str] = None) -> Any:
        """JSON の秘密を読む。壊れていても例外に値を含めない。"""
        s = self.get_string(secret_id, version_stage=version_stage)
        try:
            return json.loads(s)
        except ValueError:
            raise ValueError(f"秘密 {secret_id} は JSON ではありません") from None

    def get_field(self, secret_id: str, field: str, *, version_stage: Optional[str] = None) -> str:
        """JSON の秘密から 1 項目を文字列で取り出す（無ければ KeyError）。"""
        obj = self.get_json(secret_id, version_stage=version_stage)
        v = obj.get(field) if isinstance(obj, dict) else None
        if v is None or isinstance(v, (dict, list)):
            raise KeyError(f"秘密 {secret_id} に項目 {field} がありません")
        return str(v)

    def invalidate(self, secret_id: Optional[str] = None) -> None:
        """キャッシュを捨てる（引数なしで全部）。認証エラー＝ローテーション済みの可能性があるときに呼ぶ。"""
        with self._guard:
            for k in list(self._cache):
                if secret_id is None or k[0] == secret_id:
                    del self._cache[k]
