"""Azure Blob Storage のよく使う操作。公式 SDK（azure-storage-blob）+ マネージド ID / DefaultAzureCredential。

- アップロードは既定で上書きしない（``overwrite=False``。既にあれば BlobAlreadyExistsError）。Content-Type も付ける。
- ダウンロード・削除は 404 を None / False にする（削除は冪等）。
- 一覧は接頭辞 + 継続トークンでページングする（API のページングにそのまま使える）。
- 共有用 URL はユーザー委任 SAS（アカウントキー不要）。委任キーは最長 7 日なので使い回し、期限前に取り直す。
  開始時刻は時計のずれを見込んで少し過去にし、有効期限には上限を設ける。

必要なロール: 読み書きは「ストレージ BLOB データ共同作成者」。委任キーの取得（generateUserDelegationKey）も
このロールに含まれる（読み取り専用なら「ストレージ BLOB データ閲覧者」または「ストレージ BLOB 委任者」）。
"""
from __future__ import annotations

import threading
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import IO, Any, Optional, Union

from azure.core.credentials import TokenCredential
from azure.core.exceptions import ResourceExistsError, ResourceNotFoundError
from azure.storage.blob import (
    BlobSasPermissions,
    BlobServiceClient,
    ContentSettings,
    UserDelegationKey,
    generate_blob_sas,
)

BlobData = Union[bytes, str, IO[bytes]]

CLOCK_SKEW = timedelta(minutes=5)  # SAS の開始を少し過去にする（クライアントとサーバーの時計のずれ対策）
MAX_SAS_TTL = timedelta(days=7)  # ユーザー委任 SAS（と委任キー）の上限
DELEGATION_KEY_TTL = timedelta(days=1)  # 委任キーを取り直す間隔


class BlobAlreadyExistsError(Exception):
    """overwrite=False で既に同名の BLOB がある（409）。"""


@dataclass(frozen=True)
class BlobEntry:
    name: str
    size: int
    content_type: Optional[str]
    last_modified: Optional[datetime]
    etag: Optional[str]


@dataclass(frozen=True)
class BlobPage:
    entries: list[BlobEntry]
    continuation_token: Optional[str]


def create_blob_service_client(account_name: str, credential: TokenCredential, **kwargs: Any) -> BlobServiceClient:
    """https://<account>.blob.core.windows.net に資格情報で接続する（プロセスで 1 つを使い回す）。"""
    if not account_name.isalnum() or not 3 <= len(account_name) <= 24:
        raise ValueError(f"ストレージアカウント名が不正です（英数字 3〜24 文字）: {account_name}")
    return BlobServiceClient(f"https://{account_name}.blob.core.windows.net", credential=credential, **kwargs)


class BlobStore:
    """1 つのコンテナーを操作する。"""

    def __init__(
        self,
        service: BlobServiceClient,
        container: str,
        now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        if not service.account_name:
            raise ValueError("BlobServiceClient からアカウント名を取得できません")
        self._service = service
        self._account_name: str = service.account_name
        self._container = container
        self._cc = service.get_container_client(container)
        self._now = now
        self._key_lock = threading.Lock()
        self._key: Optional[UserDelegationKey] = None
        self._key_expiry: Optional[datetime] = None

    def upload(
        self,
        name: str,
        data: BlobData,
        *,
        content_type: str = "application/octet-stream",
        cache_control: Optional[str] = None,
        metadata: Optional[Mapping[str, str]] = None,
        overwrite: bool = False,
    ) -> str:
        """アップロードして ETag を返す。大きなファイルは SDK がブロックに分けて送る（max_concurrency で並列化）。"""
        try:
            result = self._cc.get_blob_client(name).upload_blob(
                data,
                overwrite=overwrite,
                content_settings=ContentSettings(content_type=content_type, cache_control=cache_control),
                metadata=dict(metadata) if metadata else None,
            )
        except ResourceExistsError as e:
            raise BlobAlreadyExistsError(f"BLOB は既に存在します: {self._container}/{name}") from e
        return str(result.get("etag", ""))

    def download(self, name: str) -> Optional[bytes]:
        """全体をメモリに読む。なければ None。大きいものは download_blob().chunks() で少しずつ読む。"""
        try:
            return self._cc.get_blob_client(name).download_blob().readall()
        except ResourceNotFoundError:
            return None

    def download_text(self, name: str, encoding: str = "utf-8") -> Optional[str]:
        data = self.download(name)
        return None if data is None else data.decode(encoding)

    def exists(self, name: str) -> bool:
        return bool(self._cc.get_blob_client(name).exists())

    def delete(self, name: str) -> bool:
        """スナップショットごと削除。既に無ければ False（冪等）。"""
        try:
            self._cc.delete_blob(name, delete_snapshots="include")
            return True
        except ResourceNotFoundError:
            return False

    def list_page(
        self, prefix: str = "", *, page_size: int = 100, continuation_token: Optional[str] = None
    ) -> BlobPage:
        """接頭辞で 1 ページ分を一覧する。返した継続トークンを次回に渡す（None なら最後）。"""
        if not 1 <= page_size <= 5000:
            raise ValueError("page_size は 1〜5000 にしてください")
        pages = self._cc.list_blobs(name_starts_with=prefix or None, results_per_page=page_size).by_page(
            continuation_token=continuation_token
        )
        try:
            entries = [_entry(b) for b in next(pages)]
        except StopIteration:
            return BlobPage([], None)
        return BlobPage(entries, getattr(pages, "continuation_token", None) or None)

    def iter_names(self, prefix: str = "") -> Iterator[str]:
        """接頭辞に一致する全 BLOB 名（SDK が継続トークンを追う）。"""
        for b in self._cc.list_blobs(name_starts_with=prefix or None):
            yield b.name

    def generate_read_url(
        self,
        name: str,
        ttl: timedelta = timedelta(minutes=15),
        *,
        download_as: Optional[str] = None,
        write: bool = False,
    ) -> str:
        """ユーザー委任 SAS 付きの URL を返す（既定は読み取り専用・15 分）。URL はログに出さない。

        download_as を渡すと Content-Disposition: attachment; filename=… で返させる。
        write=True はブラウザーから直接アップロードさせる用途（作成・書き込みのみ許可）。
        """
        if ttl <= timedelta(0) or ttl > MAX_SAS_TTL:
            raise ValueError("ttl は 0 より大きく 7 日以下にしてください")
        now = self._now()
        expiry = now + ttl
        key = self._delegation_key(now, expiry)
        permission = BlobSasPermissions(create=True, write=True) if write else BlobSasPermissions(read=True)
        extra: dict[str, Any] = {}
        if download_as:
            safe = download_as.replace('"', "").replace("\r", "").replace("\n", "")
            extra["content_disposition"] = f'attachment; filename="{safe}"'
        sas = generate_blob_sas(
            account_name=self._account_name,
            container_name=self._container,
            blob_name=name,
            user_delegation_key=key,
            permission=permission,
            start=now - CLOCK_SKEW,
            expiry=expiry,
            **extra,
        )
        return f"{self._cc.get_blob_client(name).url}?{sas}"

    def _delegation_key(self, now: datetime, needed_until: datetime) -> UserDelegationKey:
        """委任キーを使い回す。SAS の期限より先に切れるなら取り直す（キーの期限を超える SAS は無効になる）。"""
        with self._key_lock:
            if self._key is None or self._key_expiry is None or self._key_expiry < needed_until:
                key_expiry = min(now + MAX_SAS_TTL, max(needed_until, now + DELEGATION_KEY_TTL))
                self._key = self._service.get_user_delegation_key(
                    key_start_time=now - CLOCK_SKEW, key_expiry_time=key_expiry
                )
                self._key_expiry = key_expiry
            return self._key


def _entry(b: Any) -> BlobEntry:
    settings = getattr(b, "content_settings", None)
    return BlobEntry(
        name=b.name,
        size=int(getattr(b, "size", 0) or 0),
        content_type=getattr(settings, "content_type", None),
        last_modified=getattr(b, "last_modified", None),
        etag=getattr(b, "etag", None),
    )
