"""Google Cloud Storage の操作（公式 SDK google-cloud-storage・ADC）。鍵ファイル（JSON キー）は使わない。

認証は ADC: Cloud Run / Cloud Functions ではアタッチしたサービスアカウント、ローカルでは
``gcloud auth application-default login``。バケット名・プロジェクト ID は引数か環境変数で渡す。

提供: アップロード（content_type・if_generation_match=0 で上書き禁止）・bytes へのダウンロード（404 → None）・
exists・接頭辞での一覧（page_size と page_token）・削除（NotFound を無視）・V4 署名付き URL（最長 7 日）。
Cloud Run には秘密鍵がないので、署名付き URL は service_account_email と access_token を渡して
IAM Credentials API の signBlob で署名させる（「サービス アカウント トークン作成者」ロールが必要）。
再試行は SDK 既定に任せる（アップロードは if_generation_match を付けたときだけ SDK が再試行する）。
"""
from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass, field
from typing import Any, Iterator, Optional, Union
from urllib.parse import quote

from google.api_core import exceptions as gexc
from google.cloud.storage import Bucket, Client

#: V4 署名付き URL の最長有効期間（7 日）。
MAX_V4_EXPIRATION = dt.timedelta(days=7)


class GcsError(Exception):
    """Cloud Storage の操作に失敗した。"""


class GcsPreconditionError(GcsError):
    """if_generation_match の前提条件が満たされなかった（412）。既に存在する、または世代が変わった。"""


def _object_name(name: str) -> str:
    # オブジェクト名は UTF-8 で 1〜1024 バイト。改行と "." / ".." は使えない。
    if not name or len(name.encode("utf-8")) > 1024 or "\r" in name or "\n" in name or name in (".", ".."):
        raise ValueError(f"オブジェクト名が不正です: {name!r}")
    return name


def upload_object(
    bucket: Bucket,
    name: str,
    data: Union[bytes, str],
    *,
    content_type: str,
    overwrite: bool = False,
    if_generation_match: Optional[int] = None,
    cache_control: Optional[str] = None,
    metadata: Optional[dict[str, str]] = None,
    timeout: float = 60.0,
) -> int:
    """アップロードして世代（generation）を返す。

    既定は ``if_generation_match=0``（存在しないときだけ作る）。``overwrite=True`` で上書きを許し、
    ``if_generation_match`` に既知の世代を渡すと楽観ロックになる（こちらが優先）。
    """
    blob = bucket.blob(_object_name(name))
    if cache_control:
        blob.cache_control = cache_control
    if metadata:
        blob.metadata = metadata
    match = if_generation_match if if_generation_match is not None else (None if overwrite else 0)
    try:
        blob.upload_from_string(data, content_type=content_type, if_generation_match=match, timeout=timeout)
    except gexc.PreconditionFailed as e:
        raise GcsPreconditionError(
            f"gs://{bucket.name}/{name} の前提条件（if_generation_match={match}）が満たされません"
        ) from e
    return int(blob.generation)


def download_object(bucket: Bucket, name: str, *, timeout: float = 60.0) -> Optional[bytes]:
    """bytes にダウンロードする。存在しなければ None。大きいファイルは download_to_filename を使う。"""
    try:
        return bytes(bucket.blob(_object_name(name)).download_as_bytes(timeout=timeout))
    except gexc.NotFound:
        return None


def object_exists(bucket: Bucket, name: str) -> bool:
    return bool(bucket.blob(_object_name(name)).exists())


@dataclass(frozen=True)
class ObjectSummary:
    name: str
    size: int
    content_type: Optional[str]
    generation: Optional[int]
    updated: Optional[dt.datetime]


@dataclass(frozen=True)
class ListPage:
    items: list[ObjectSummary] = field(default_factory=list)
    next_page_token: Optional[str] = None


def list_objects(
    client: Client,
    bucket_name: str,
    *,
    prefix: Optional[str] = None,
    page_size: int = 100,
    page_token: Optional[str] = None,
    delimiter: Optional[str] = None,
) -> ListPage:
    """1 ページ分を一覧する。next_page_token を次の呼び出しの page_token に渡す。

    max_results は「全体の上限」なので使わず、page_size と最初のページだけを読む。
    """
    if not 1 <= page_size <= 1000:
        raise ValueError("page_size は 1〜1000 にしてください")
    iterator = client.list_blobs(bucket_name, prefix=prefix, delimiter=delimiter, page_size=page_size, page_token=page_token)
    page = next(iterator.pages, None)
    blobs = list(page) if page is not None else []
    items = [
        ObjectSummary(
            name=b.name,
            size=int(b.size or 0),
            content_type=b.content_type,
            generation=int(b.generation) if b.generation is not None else None,
            updated=b.updated,
        )
        for b in blobs
    ]
    return ListPage(items=items, next_page_token=iterator.next_page_token or None)


def iter_objects(client: Client, bucket_name: str, prefix: str, *, page_size: int = 1000, max_items: int = 100_000) -> Iterator[ObjectSummary]:
    """接頭辞に一致するものを全件たどる（上限付き。暴走防止）。"""
    token: Optional[str] = None
    n = 0
    while True:
        page = list_objects(client, bucket_name, prefix=prefix, page_size=page_size, page_token=token)
        for item in page.items:
            if n >= max_items:
                return
            n += 1
            yield item
        token = page.next_page_token
        if not token:
            return


def delete_object(bucket: Bucket, name: str, *, if_generation_match: Optional[int] = None) -> None:
    """削除する。存在しなくても成功（冪等）。if_generation_match を渡すとその世代のときだけ消す。"""
    try:
        bucket.blob(_object_name(name)).delete(if_generation_match=if_generation_match)
    except gexc.NotFound:
        return
    except gexc.PreconditionFailed as e:
        raise GcsPreconditionError(f"gs://{bucket.name}/{name} の世代が一致しないため削除しませんでした") from e


def signing_identity_from_adc() -> tuple[str, str]:
    """ADC のサービスアカウントのメールとアクセストークンを返す（Cloud Run / Functions で署名付き URL を作るため）。

    ローカルのユーザー資格情報（gcloud auth application-default login）にはサービスアカウントがないので使えない。
    その場合は ``gcloud auth application-default login --impersonate-service-account=...`` で成り代わる。
    """
    import google.auth
    import google.auth.transport.requests

    credentials, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
    credentials.refresh(google.auth.transport.requests.Request())  # メタデータ サーバーからメールとトークンを得る
    email = getattr(credentials, "service_account_email", None)
    if not email or email == "default" or not credentials.token:
        raise GcsError("ADC の資格情報がサービスアカウントではないため、署名付き URL を作れません")
    return email, credentials.token


def generate_signed_url(
    bucket: Bucket,
    name: str,
    *,
    method: str = "GET",
    expires_in: dt.timedelta = dt.timedelta(minutes=15),
    content_type: Optional[str] = None,
    download_file_name: Optional[str] = None,
    service_account_email: Optional[str] = None,
    access_token: Optional[str] = None,
) -> str:
    """V4 署名付き URL を作る。

    鍵を持たない環境（Cloud Run など）では service_account_email と access_token を渡す（signing_identity_from_adc の戻り値）。
    サービスアカウントに自分自身への roles/iam.serviceAccountTokenCreator が要る。
    PUT 用は content_type を固定する（クライアントは同じ Content-Type を送る必要がある）。
    """
    if method not in ("GET", "PUT", "DELETE"):
        raise ValueError("method は GET / PUT / DELETE のいずれかにしてください")
    if not dt.timedelta(seconds=1) <= expires_in <= MAX_V4_EXPIRATION:
        raise ValueError("expires_in は 1 秒〜7 日にしてください")
    if (service_account_email is None) != (access_token is None):
        raise ValueError("service_account_email と access_token は両方渡すか、両方省いてください")
    kwargs: dict[str, Any] = {"version": "v4", "expiration": expires_in, "method": method}
    if method == "PUT" and content_type:
        kwargs["content_type"] = content_type
    if method == "GET" and download_file_name:
        # 引用符・改行を除き、日本語名は RFC 5987 の filename* で渡す。
        ascii_name = re.sub(r'[^A-Za-z0-9._-]', "_", download_file_name)
        kwargs["response_disposition"] = f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(download_file_name, safe='')}"
    if service_account_email is not None:
        kwargs["service_account_email"] = service_account_email
        kwargs["access_token"] = access_token
    return str(bucket.blob(_object_name(name)).generate_signed_url(**kwargs))
