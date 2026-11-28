"""Azure Cosmos DB（NoSQL API）のリポジトリ。公式 SDK（azure-cosmos）+ マネージド ID / DefaultAzureCredential。

- 404 は None（delete は False）にし、409（作成の重複）・412（ETag 不一致）は独自例外にする。
- ``replace`` は ``_etag`` を使った楽観ロック（``MatchConditions.IfNotModified``）。
- ``update`` は「読む → 関数で変更 → ETag 付きで置き換え」を 412 のたびに読み直して再実行する。
- ``patch`` は部分更新（読まずに set / incr / add / remove）。``filter_predicate`` で条件付きにできる。
- クエリは必ずパラメーター付き（文字列連結しない）。``query_page`` は継続トークンでページングする。

429（スロットリング）は SDK が既定で再試行する（``retry_total`` などは CosmosClient 側の設定）。ここでは重ねない。
データプレーンの RBAC（「Cosmos DB 組み込みデータ共同作成者」）をマネージド ID に割り当てておくこと。
"""
from __future__ import annotations

import copy
from collections.abc import Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Optional, Union

from azure.core import MatchConditions
from azure.core.credentials import TokenCredential
from azure.cosmos import ContainerProxy, CosmosClient
from azure.cosmos.exceptions import (
    CosmosAccessConditionFailedError,
    CosmosHttpResponseError,
    CosmosResourceExistsError,
    CosmosResourceNotFoundError,
)

PartitionKey = Union[str, int, float, bool, None, Sequence[Union[str, int, float, bool, None]]]
Item = dict[str, Any]


class CosmosRepositoryError(Exception):
    """このリポジトリが送出する例外の基底。"""


class ItemAlreadyExistsError(CosmosRepositoryError):
    """同じ id とパーティションキーのアイテムが既にある（409）。"""


class PreconditionFailedError(CosmosRepositoryError):
    """ETag が古い、または patch の filter_predicate を満たさない（412）。読み直して判断する。"""


def create_cosmos_client(endpoint: str, credential: TokenCredential, **kwargs: Any) -> CosmosClient:
    """CosmosClient を作る（プロセスで 1 つを使い回す）。endpoint は https://<account>.documents.azure.com:443/。"""
    if not endpoint.startswith("https://"):
        raise ValueError(f"endpoint は https:// で始めてください: {endpoint}")
    return CosmosClient(endpoint, credential=credential, **kwargs)


def _is_412(e: CosmosHttpResponseError) -> bool:
    return isinstance(e, CosmosAccessConditionFailedError) or e.status_code == 412


def _check_id(item_id: str) -> str:
    if not item_id or len(item_id) > 255 or any(c in item_id for c in "/\\?#"):
        raise ValueError(f"id が不正です（空・255 文字超・/ \\ ? # を含む）: {item_id!r}")
    return item_id


@dataclass(frozen=True)
class Page:
    items: list[Item]
    # 次のページの継続トークン。None なら最後のページ。クライアントに返すときは不透明な文字列として扱う。
    continuation_token: Optional[str]


class CosmosRepository:
    """1 つのコンテナーを操作する。パーティションキーの値は呼び出し側が渡す。"""

    def __init__(self, container: ContainerProxy) -> None:
        self._c = container

    def get(self, item_id: str, partition_key: PartitionKey) -> Optional[Item]:
        """ポイント読み取り（最安の読み方）。なければ None。"""
        try:
            return dict(self._c.read_item(item=item_id, partition_key=partition_key))
        except CosmosResourceNotFoundError:
            return None

    def create(self, item: Mapping[str, Any]) -> Item:
        """新規作成。既にあれば ItemAlreadyExistsError（上書きしたいなら upsert）。"""
        _check_id(str(item.get("id", "")))
        try:
            return dict(self._c.create_item(body=dict(item)))
        except CosmosResourceExistsError as e:
            raise ItemAlreadyExistsError(f"アイテムは既に存在します: id={item.get('id')}") from e

    def upsert(self, item: Mapping[str, Any]) -> Item:
        """なければ作成・あれば丸ごと置き換え（同時更新の競合は検出しない）。"""
        _check_id(str(item.get("id", "")))
        return dict(self._c.upsert_item(body=dict(item)))

    def replace(self, item: Mapping[str, Any], etag: Optional[str] = None) -> Item:
        """ETag が一致するときだけ置き換える。etag を省くと item["_etag"]（読んだときの値）を使う。"""
        tag = etag or item.get("_etag")
        if not tag:
            raise ValueError("replace には etag（または読み取り結果の _etag）が必要です")
        try:
            return dict(
                self._c.replace_item(
                    item=_check_id(str(item["id"])),
                    body=dict(item),
                    etag=tag,
                    match_condition=MatchConditions.IfNotModified,
                )
            )
        except CosmosHttpResponseError as e:
            if _is_412(e):
                raise PreconditionFailedError(f"他で更新されています（ETag 不一致）: id={item['id']}") from e
            raise

    def update(
        self,
        item_id: str,
        partition_key: PartitionKey,
        mutate: Callable[[Item], Optional[Item]],
        max_attempts: int = 5,
    ) -> Optional[Item]:
        """読み直しつきの更新。mutate は複製を受け取り、変更後を返す（None を返すと中断）。なければ None。

        mutate は 412 のたびに再実行されるので、外部への副作用（メール送信など）を入れない。
        """
        for _ in range(max_attempts):
            current = self.get(item_id, partition_key)
            if current is None:
                return None
            changed = mutate(copy.deepcopy(current))
            if changed is None:
                return current
            changed["id"] = current["id"]  # id の書き換えは別アイテムになるので禁止
            try:
                return self.replace(changed, etag=current["_etag"])
            except PreconditionFailedError:
                continue
        raise PreconditionFailedError(f"競合が続いたため更新できませんでした（{max_attempts} 回）: id={item_id}")

    def patch(
        self,
        item_id: str,
        partition_key: PartitionKey,
        operations: list[dict[str, Any]],
        *,
        filter_predicate: Optional[str] = None,
        etag: Optional[str] = None,
    ) -> Optional[Item]:
        """部分更新。例: [{"op": "incr", "path": "/count", "value": 1}]。1 回に 10 操作まで。なければ None。

        filter_predicate（例 "from c where c.status = 'open'"）を満たさないと 412 → PreconditionFailedError。
        """
        if not 1 <= len(operations) <= 10:
            raise ValueError("patch の操作は 1〜10 件にしてください")
        kwargs: dict[str, Any] = {}
        if filter_predicate:
            kwargs["filter_predicate"] = filter_predicate
        if etag:
            kwargs.update(etag=etag, match_condition=MatchConditions.IfNotModified)
        try:
            return dict(
                self._c.patch_item(item=item_id, partition_key=partition_key, patch_operations=operations, **kwargs)
            )
        except CosmosResourceNotFoundError:
            return None
        except CosmosHttpResponseError as e:
            if _is_412(e):
                raise PreconditionFailedError(f"patch の条件を満たしません: id={item_id}") from e
            raise

    def delete(self, item_id: str, partition_key: PartitionKey, etag: Optional[str] = None) -> bool:
        """削除。既に無ければ False（冪等）。etag を渡すと一致したときだけ消す。"""
        kwargs: dict[str, Any] = {}
        if etag:
            kwargs.update(etag=etag, match_condition=MatchConditions.IfNotModified)
        try:
            self._c.delete_item(item=item_id, partition_key=partition_key, **kwargs)
            return True
        except CosmosResourceNotFoundError:
            return False
        except CosmosHttpResponseError as e:
            if _is_412(e):
                raise PreconditionFailedError(f"他で更新されています（ETag 不一致）: id={item_id}") from e
            raise

    def query(
        self,
        sql: str,
        parameters: Optional[Mapping[str, Any]] = None,
        partition_key: PartitionKey = None,
        page_size: Optional[int] = None,
    ) -> Iterator[Item]:
        """全件をイテレートする（SDK が継続トークンを追う）。partition_key を省くとパーティションをまたぐ。"""
        yield from self._query_items(sql, parameters, partition_key, page_size)

    def query_page(
        self,
        sql: str,
        parameters: Optional[Mapping[str, Any]] = None,
        *,
        page_size: int = 100,
        continuation_token: Optional[str] = None,
        partition_key: PartitionKey = None,
    ) -> Page:
        """1 ページだけ取る（API のページングに使う）。返した継続トークンを次回そのまま渡す。"""
        if page_size < 1:
            raise ValueError("page_size は 1 以上にしてください")
        pager = self._query_items(sql, parameters, partition_key, page_size).by_page(continuation_token)
        try:
            items = [dict(x) for x in next(pager)]
        except StopIteration:
            return Page([], None)
        return Page(items, getattr(pager, "continuation_token", None) or None)

    def _query_items(
        self, sql: str, parameters: Optional[Mapping[str, Any]], partition_key: PartitionKey, page_size: Optional[int]
    ) -> Any:
        params = [{"name": k if k.startswith("@") else f"@{k}", "value": v} for k, v in (parameters or {}).items()]
        kwargs: dict[str, Any] = {"query": sql, "parameters": params}
        if partition_key is not None:
            kwargs["partition_key"] = partition_key  # None を渡さない（省略＝パーティションをまたぐクエリ）
        if page_size is not None:
            kwargs["max_item_count"] = page_size
        return self._c.query_items(**kwargs)
