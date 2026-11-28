"""Firestore（ネイティブ モード）のリポジトリ（公式 SDK google-cloud-firestore・ADC）。鍵ファイルは使わない。

認証は ADC: Cloud Run / Functions ではアタッチしたサービスアカウント（roles/datastore.user）、
ローカルでは ``gcloud auth application-default login``。プロジェクト ID・データベース ID は引数か環境変数で渡す。

提供: 型付きの読み書き（from_dict / to_dict）・get（なければ None）・create（既存なら DocumentAlreadyExistsError）・
update の前提条件（``option=client.write_option(last_update_time=...)``）による楽観ロック・
start_after のカーソルでのページング・``@transactional``（google.cloud.firestore.transactional） のトランザクション・バッチ書き込み（500 件ずつ）。
再試行は SDK 既定に任せる（トランザクションは ABORTED のとき SDK が関数ごと再実行する）。
"""
from __future__ import annotations

import base64
import datetime as dt
import json
from dataclasses import dataclass, field
from typing import Any, Callable, Generic, Optional, TypeVar

from google.api_core import exceptions as gexc
from google.cloud.firestore import Client, Query, transactional

T = TypeVar("T")


class FirestoreRepositoryError(Exception):
    """リポジトリの操作に失敗した。"""


class DocumentAlreadyExistsError(FirestoreRepositoryError):
    """同じ ID の文書が既にある（create の AlreadyExists）。"""


class DocumentNotFoundError(FirestoreRepositoryError):
    """更新しようとした文書がない（NotFound）。"""


class StaleDocumentError(FirestoreRepositoryError):
    """last_update_time が一致しない（読み取り後に他で更新された）。読み直して再実行する。"""


@dataclass(frozen=True)
class StoredDocument(Generic[T]):
    id: str
    data: T
    update_time: dt.datetime
    create_time: Optional[dt.datetime] = None


@dataclass(frozen=True)
class Page(Generic[T]):
    items: list[StoredDocument[T]] = field(default_factory=list)
    next_cursor: Optional[str] = None


def _encode_cursor(value: Any, doc_id: str) -> str:
    # 並べ替えフィールドの値と文書 ID を base64url の JSON にする（API の応答にそのまま返せる）。
    if isinstance(value, dt.datetime):
        value = {"$ts": value.isoformat()}
    elif value is not None and not isinstance(value, (str, int, float, bool)):
        raise TypeError("並べ替えフィールドは文字列・数値・真偽値・None・datetime にしてください")
    return base64.urlsafe_b64encode(json.dumps([value, doc_id]).encode()).decode().rstrip("=")


def _decode_cursor(cursor: str) -> tuple[Any, str]:
    try:
        raw = json.loads(base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)))
    except (ValueError, TypeError) as e:
        raise ValueError("カーソルが不正です") from e
    if not isinstance(raw, list) or len(raw) != 2 or not isinstance(raw[1], str):
        raise ValueError("カーソルが不正です")
    value, doc_id = raw
    if isinstance(value, dict) and "$ts" in value:
        value = dt.datetime.fromisoformat(value["$ts"])
    elif isinstance(value, (dict, list)):
        raise ValueError("カーソルが不正です")
    return value, doc_id


class FirestoreRepository(Generic[T]):
    """1 つのコレクションを型付きで扱う。from_dict で読み取り時に形を確かめる（Firestore はスキーマを強制しない）。"""

    def __init__(
        self,
        client: Client,
        collection_path: str,
        *,
        from_dict: Callable[[dict[str, Any], str], T],
        to_dict: Callable[[T], dict[str, Any]],
    ) -> None:
        self._client = client
        self.collection_path = collection_path
        self._collection = client.collection(collection_path)
        self._from_dict = from_dict
        self._to_dict = to_dict

    def ref(self, doc_id: str) -> Any:
        # 文書 ID は 1〜1500 バイト。'/' を含むとサブコレクションのパスになるので拒否する。'.' '..' と __.*__ は予約。
        if (
            not doc_id
            or "/" in doc_id
            or doc_id in (".", "..")
            or (doc_id.startswith("__") and doc_id.endswith("__"))
            or len(doc_id.encode()) > 1500
        ):
            raise ValueError(f"文書 ID が不正です: {doc_id!r}")
        return self._collection.document(doc_id)

    def _stored(self, snap: Any) -> StoredDocument[T]:
        return StoredDocument(id=snap.id, data=self._from_dict(snap.to_dict() or {}, snap.id), update_time=snap.update_time, create_time=snap.create_time)

    def get(self, doc_id: str) -> Optional[StoredDocument[T]]:
        """取得する。存在しなければ None。"""
        snap = self.ref(doc_id).get()
        return self._stored(snap) if snap.exists else None

    def create(self, doc_id: str, data: T) -> dt.datetime:
        """作成して update_time を返す。既に同じ ID があれば DocumentAlreadyExistsError（冪等な登録に向く）。"""
        try:
            return self.ref(doc_id).create(self._to_dict(data)).update_time
        except gexc.AlreadyExists as e:
            raise DocumentAlreadyExistsError(f"{self.collection_path}/{doc_id} は既に存在します") from e

    def update(self, doc_id: str, patch: dict[str, Any], expected_update_time: dt.datetime) -> dt.datetime:
        """読んだ時点の update_time を前提条件にして部分更新する。新しい update_time を返す。

        patch のキーはフィールドパス（"profile.name" など）で、to_dict は通らない。
        """
        option = self._client.write_option(last_update_time=expected_update_time)
        try:
            return self.ref(doc_id).update(patch, option=option).update_time
        except gexc.FailedPrecondition as e:
            raise StaleDocumentError(f"{self.collection_path}/{doc_id} は読み取り後に更新されています") from e
        except gexc.NotFound as e:
            raise DocumentNotFoundError(f"{self.collection_path}/{doc_id} が見つかりません") from e

    def list_page(
        self,
        *,
        page_size: int = 50,
        cursor: Optional[str] = None,
        order_by: Optional[str] = None,
        descending: bool = False,
    ) -> Page[T]:
        """1 ページ分を返す。並べ替えは指定フィールド＋文書 ID（同値でも安定）。next_cursor を次の呼び出しに渡す。

        where と order_by を組み合わせるときは複合インデックスが要る。
        """
        if not 1 <= page_size <= 500:
            raise ValueError("page_size は 1〜500 にしてください")
        direction = Query.DESCENDING if descending else Query.ASCENDING
        name = "__name__"  # FieldPath.document_id()
        q = self._collection.order_by(order_by, direction=direction).order_by(name, direction=direction) if order_by else self._collection.order_by(name, direction=direction)
        if cursor:
            value, doc_id = _decode_cursor(cursor)
            q = q.start_after({order_by: value, name: doc_id} if order_by else {name: doc_id})
        # 1 件多く読んで「次があるか」を判定する（最後のページで空のページを返さないため）。
        snaps = list(q.limit(page_size + 1).stream())
        page = snaps[:page_size]
        next_cursor = None
        if len(snaps) > page_size and page:
            last = page[-1]
            next_cursor = _encode_cursor(last.get(order_by) if order_by else None, last.id)
        return Page(items=[self._stored(s) for s in page], next_cursor=next_cursor)

    def mutate(self, doc_id: str, fn: Callable[[Optional[T]], Optional[T]], *, max_attempts: int = 5) -> Optional[T]:
        """トランザクションで読み取り→変更→書き込みする。fn は競合時に再実行されるので副作用を持たせない。

        fn が None を返したら書き込まない。戻り値は書き込んだ値（書かなければ現在の値）。
        """
        ref = self.ref(doc_id)

        @transactional
        def run(transaction: Any) -> Optional[T]:
            snap = ref.get(transaction=transaction)
            current = self._from_dict(snap.to_dict() or {}, doc_id) if snap.exists else None
            nxt = fn(current)
            if nxt is None:
                return current
            transaction.set(ref, self._to_dict(nxt))
            return nxt

        return run(self._client.transaction(max_attempts=max_attempts))

    def set_many(self, items: list[tuple[str, T]], *, chunk_size: int = 500, merge: bool = False) -> int:
        """chunk_size 件（既定 500）ずつの WriteBatch に分けて順にコミットする。

        各バッチの中は原子的だが、バッチ間は原子的ではない。1 リクエストは 10 MiB 以下という制限もあるので、
        大きな文書は chunk_size を下げる。原子性が要らない大量書き込みは client.bulk_writer() も使える。
        """
        if not 1 <= chunk_size <= 500:
            raise ValueError("chunk_size は 1〜500 にしてください")
        written = 0
        for i in range(0, len(items), chunk_size):
            batch = self._client.batch()
            chunk = items[i : i + chunk_size]
            for doc_id, data in chunk:
                batch.set(self.ref(doc_id), self._to_dict(data), merge=merge)
            batch.commit()
            written += len(chunk)
        return written
