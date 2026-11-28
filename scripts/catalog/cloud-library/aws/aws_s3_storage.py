"""Amazon S3 のオブジェクト操作（boto3・公式 SDK 版）。

資格情報は既定のチェーン（Lambda / ECS / EC2 の IAM ロール、ローカルは AWS_PROFILE 等）に任せ、コードにキーを書かない。
提供: put（ContentType・IfNoneMatch='*' で上書き禁止）・get を bytes で・head で存在確認（404 → None）・
get_paginator('list_objects_v2') での一覧・削除・generate_presigned_url による署名付き GET / PUT（有効期限は最大 7 日）。
再試行は botocore の standard モードに任せ、ここでは重ねない。
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Iterator, Mapping, Optional, Union
from urllib.parse import quote

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

#: SigV4 の署名付き URL の有効期限の上限（7 日）。IAM ロールの一時資格情報では、セッションの失効時刻で先に切れる。
S3_PRESIGN_MAX_SECONDS = 7 * 24 * 60 * 60


def create_s3_client(region: Optional[str] = None) -> Any:
    """リージョンは引数か AWS_REGION。資格情報は渡さない（既定のチェーン）。

    signature_version='s3v4' を明示する（省略すると generate_presigned_url が旧方式の SigV2 になることがある）。
    """
    region = region or os.environ.get("AWS_REGION")
    if not region:
        raise ValueError("リージョンを引数か環境変数 AWS_REGION で指定してください")
    return boto3.client("s3", region_name=region, config=Config(signature_version="s3v4", retries={"mode": "standard"}))


class S3ObjectExistsError(Exception):
    """overwrite=False の put で、同じキーが既にある（412 PreconditionFailed）。"""

    def __init__(self, bucket: str, key: str) -> None:
        super().__init__(f"s3://{bucket}/{key} は既に存在します（上書き禁止）")
        self.bucket = bucket
        self.key = key


@dataclass
class S3ObjectInfo:
    key: str
    size: int
    etag: Optional[str] = None
    last_modified: Optional[datetime] = None
    content_type: Optional[str] = None
    metadata: dict[str, str] = field(default_factory=dict)


@dataclass
class S3GetResult(S3ObjectInfo):
    body: bytes = b""


def _error_code(e: ClientError) -> str:
    return str(e.response.get("Error", {}).get("Code", ""))


def _status(e: ClientError) -> Optional[int]:
    return e.response.get("ResponseMetadata", {}).get("HTTPStatusCode")


def _is_not_found(e: ClientError) -> bool:
    return _error_code(e) in ("404", "NoSuchKey", "NotFound") or _status(e) == 404


def _check_key(key: str) -> str:
    if not key or key.startswith("/") or len(key.encode("utf-8")) > 1024:
        raise ValueError(f"オブジェクトキーが不正です（空・先頭の / ・1024 バイト超）: {key!r}")
    return key


def _check_expires(seconds: int) -> int:
    if not isinstance(seconds, int) or not 1 <= seconds <= S3_PRESIGN_MAX_SECONDS:
        raise ValueError(f"有効期限は 1〜{S3_PRESIGN_MAX_SECONDS} 秒の整数で指定してください: {seconds}")
    return seconds


class S3Storage:
    """1 つのバケットに対する読み書き。client は boto3.client('s3') を渡す（テストでは Stubber を付けたもの）。"""

    def __init__(self, client: Any, bucket: str) -> None:
        if not bucket:
            raise ValueError("バケット名が必要です")
        self.client = client
        self.bucket = bucket

    def put(
        self,
        key: str,
        body: Union[bytes, str],
        *,
        content_type: Optional[str] = None,
        overwrite: bool = True,
        metadata: Optional[Mapping[str, str]] = None,
        cache_control: Optional[str] = None,
    ) -> dict[str, Optional[str]]:
        """アップロードする。overwrite=False なら作成のみ（同時に作ろうとしても片方だけ成功）。"""
        data = body.encode("utf-8") if isinstance(body, str) else body
        params: dict[str, Any] = {
            "Bucket": self.bucket,
            "Key": _check_key(key),
            "Body": data,
            "ContentType": content_type or ("text/plain; charset=utf-8" if isinstance(body, str) else "application/octet-stream"),
        }
        if metadata:
            params["Metadata"] = dict(metadata)
        if cache_control:
            params["CacheControl"] = cache_control
        if not overwrite:
            params["IfNoneMatch"] = "*"
        try:
            res = self.client.put_object(**params)
        except ClientError as e:
            # 412 = 既にある。409 ConditionalRequestConflict（同じキーへの同時書き込み）は再試行してよい失敗なのでそのまま投げる。
            if not overwrite and (_status(e) == 412 or _error_code(e) == "PreconditionFailed"):
                raise S3ObjectExistsError(self.bucket, key) from None
            raise
        return {"etag": res.get("ETag"), "version_id": res.get("VersionId")}

    def get(self, key: str) -> Optional[S3GetResult]:
        """中身を bytes で読む。無ければ None。大きいファイルは res['Body'].iter_chunks() でストリームのまま扱う。"""
        try:
            res = self.client.get_object(Bucket=self.bucket, Key=_check_key(key))
        except ClientError as e:
            if _is_not_found(e):
                return None
            raise
        stream = res["Body"]
        try:
            data = stream.read()
        finally:
            stream.close()
        return S3GetResult(
            key=key, size=res.get("ContentLength", len(data)), etag=res.get("ETag"), last_modified=res.get("LastModified"),
            content_type=res.get("ContentType"), metadata=res.get("Metadata", {}), body=data,
        )

    def head(self, key: str) -> Optional[S3ObjectInfo]:
        """存在確認とメタデータ。HEAD は本文が無いので 404 は Error.Code '404' で返る。"""
        try:
            res = self.client.head_object(Bucket=self.bucket, Key=_check_key(key))
        except ClientError as e:
            if _is_not_found(e):
                return None
            raise
        return S3ObjectInfo(
            key=key, size=res.get("ContentLength", 0), etag=res.get("ETag"), last_modified=res.get("LastModified"),
            content_type=res.get("ContentType"), metadata=res.get("Metadata", {}),
        )

    def exists(self, key: str) -> bool:
        return self.head(key) is not None

    def list(self, prefix: str = "", *, page_size: int = 1000) -> Iterator[S3ObjectInfo]:
        """prefix 配下を順に列挙する（ContinuationToken はページネーターが辿る）。"""
        paginator = self.client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix, PaginationConfig={"PageSize": page_size}):
            for c in page.get("Contents", []):
                yield S3ObjectInfo(key=c["Key"], size=c.get("Size", 0), etag=c.get("ETag"), last_modified=c.get("LastModified"))

    def delete(self, key: str) -> None:
        """削除する。無いキーでも成功する（S3 の DELETE は冪等）。"""
        self.client.delete_object(Bucket=self.bucket, Key=_check_key(key))

    def presign_get(self, key: str, expires_in: int = 900, *, download_name: Optional[str] = None) -> str:
        """ダウンロード用の署名付き GET。download_name で保存名（Content-Disposition: attachment）を指定する。"""
        params: dict[str, Any] = {"Bucket": self.bucket, "Key": _check_key(key)}
        if download_name:
            params["ResponseContentDisposition"] = f"attachment; filename*=UTF-8''{quote(download_name, safe='')}"
        return str(self.client.generate_presigned_url("get_object", Params=params, ExpiresIn=_check_expires(expires_in)))

    def presign_put(self, key: str, content_type: str, expires_in: int = 900) -> str:
        """ブラウザから直接アップロードさせる署名付き PUT。送信側は同じ Content-Type ヘッダーで PUT する（違えば 403）。"""
        params = {"Bucket": self.bucket, "Key": _check_key(key), "ContentType": content_type}
        return str(self.client.generate_presigned_url("put_object", Params=params, ExpiresIn=_check_expires(expires_in)))
