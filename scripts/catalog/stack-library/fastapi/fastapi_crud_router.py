"""APIRouter の CRUD（FastAPI 0.165 / Pydantic 2）。例として「items」資源を所有者ごとに扱う。

- モデル: ItemCreate（作成）/ ItemUpdate（PATCH の部分更新。送られた項目だけ変える）/ ItemRead（応答）。
  保存形の ItemRecord は owner_id や internal_note などの内部項目を持つが、response_model=ItemRead で応答には出さない。
- ページング: 作成日時＋ID のカーソル（不透明な base64url 文字列）。limit は 1〜100。並びは作成の古い順。
- エラー: 存在しない・他人のもの → 404（存在を漏らさない）、同じ所有者で同名 → 409、If-Match の版が古い → 412、
  カーソルが不正 → 400。エラーの本文は HTTPException の detail（fastapi_app の problem+json ハンドラーと組み合わせられる）。
- 依存: リポジトリは ItemRepository（Protocol）で受け、Depends(get_item_repository) で差し込む。
  既定は app.state.item_repository を返す。テストや別実装は app.dependency_overrides で差し替える。
  所有者 ID は create_items_router(get_owner_id=...) で渡す依存から取る（認証と組み合わせる。fastapi_auth の Principal.subject など）。
- 楽観ロック: 応答に ETag（版番号）を付け、PATCH / DELETE は If-Match があれば版を確かめる（require_if_match=True で必須にできる）。

InMemoryItemRepository は開発・テスト用（プロセス内のみ・再起動で消える）。本番は同じ Protocol を DB で実装する
（name の一意性は (owner_id, name) の UNIQUE 制約、版は UPDATE ... WHERE version = :expected で確かめる）。

ルート関数の注釈（Owner など）は関数内で作るため、このファイルでは from __future__ import annotations を使わない
（文字列の注釈になると FastAPI が依存を解決できず、クエリ引数として扱ってしまう）。
"""
import asyncio
import base64
import binascii
import json
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from typing import Annotated, Any, Literal, Protocol

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

ItemStatus = Literal["active", "archived"]
ItemName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ItemDescription = Annotated[str, StringConstraints(max_length=2000)]

MAX_PAGE_SIZE = 100


# --- モデル -------------------------------------------------------------------------------------


class ItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: ItemName
    description: ItemDescription | None = None
    status: ItemStatus = "active"


class ItemUpdate(BaseModel):
    """部分更新。送られた項目だけを変える（model_fields_set）。description は null で消せるが、name・status に null は不可。"""

    model_config = ConfigDict(extra="forbid")

    name: ItemName | None = None
    description: ItemDescription | None = None
    status: ItemStatus | None = None

    @model_validator(mode="after")
    def _check(self) -> "ItemUpdate":
        if not self.model_fields_set:
            raise ValueError("更新する項目を 1 つ以上指定する")
        for name in ("name", "status"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} に null は指定できない")
        return self

    def changes(self) -> dict[str, Any]:
        return self.model_dump(exclude_unset=True)


class ItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None
    status: ItemStatus
    version: int = Field(description="楽観ロック用の版。ETag と同じ値")
    created_at: datetime
    updated_at: datetime


class ItemPage(BaseModel):
    items: list[ItemRead]
    next_cursor: str | None = Field(description="次のページのカーソル。最後のページなら null")


@dataclass
class ItemRecord:
    """保存形。owner_id と internal_note は応答に出さない内部項目。"""

    id: uuid.UUID
    owner_id: str
    name: str
    description: str | None
    status: ItemStatus
    created_at: datetime
    updated_at: datetime
    version: int = 1
    internal_note: str | None = None


# --- リポジトリ ---------------------------------------------------------------------------------


class DuplicateItemError(Exception):
    """同じ所有者に同名の item がある。"""


class VersionConflictError(Exception):
    """expected_version と保存されている版が違う（他の更新が先に入った）。"""


Cursor = tuple[datetime, uuid.UUID]


class ItemRepository(Protocol):
    async def get(self, owner_id: str, item_id: uuid.UUID) -> ItemRecord | None: ...

    async def list(self, owner_id: str, *, limit: int, after: Cursor | None = None,
                   status: ItemStatus | None = None) -> list[ItemRecord]:
        """(created_at, id) の昇順で、after より後を最大 limit 件。"""
        ...

    async def create(self, owner_id: str, data: ItemCreate) -> ItemRecord: ...

    async def update(self, owner_id: str, item_id: uuid.UUID, changes: dict[str, Any], *,
                     expected_version: int | None = None) -> ItemRecord | None:
        """なければ None。版が違えば VersionConflictError、同名なら DuplicateItemError。"""
        ...

    async def delete(self, owner_id: str, item_id: uuid.UUID, *, expected_version: int | None = None) -> bool: ...


@dataclass
class InMemoryItemRepository:
    """メモリ上の実装（開発・テスト用）。asyncio.Lock で読み書きをまとめる。"""

    now: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))
    _items: dict[uuid.UUID, ItemRecord] = field(default_factory=dict)
    _lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    async def get(self, owner_id: str, item_id: uuid.UUID) -> ItemRecord | None:
        rec = self._items.get(item_id)
        return replace(rec) if rec and rec.owner_id == owner_id else None

    async def list(self, owner_id: str, *, limit: int, after: Cursor | None = None,
                   status: ItemStatus | None = None) -> list[ItemRecord]:
        rows = sorted((r for r in self._items.values() if r.owner_id == owner_id and (status is None or r.status == status)),
                      key=lambda r: (r.created_at, r.id))
        if after is not None:
            rows = [r for r in rows if (r.created_at, r.id) > after]
        return [replace(r) for r in rows[:limit]]

    async def create(self, owner_id: str, data: ItemCreate) -> ItemRecord:
        async with self._lock:
            self._ensure_unique(owner_id, data.name, None)
            ts = self.now()
            rec = ItemRecord(id=uuid.uuid4(), owner_id=owner_id, name=data.name, description=data.description,
                             status=data.status, created_at=ts, updated_at=ts)
            self._items[rec.id] = rec
            return replace(rec)

    async def update(self, owner_id: str, item_id: uuid.UUID, changes: dict[str, Any], *,
                     expected_version: int | None = None) -> ItemRecord | None:
        async with self._lock:
            rec = self._items.get(item_id)
            if rec is None or rec.owner_id != owner_id:
                return None
            if expected_version is not None and rec.version != expected_version:
                raise VersionConflictError
            if "name" in changes:
                self._ensure_unique(owner_id, changes["name"], item_id)
            updated = replace(rec, **changes, version=rec.version + 1, updated_at=self.now())
            self._items[item_id] = updated
            return replace(updated)

    async def delete(self, owner_id: str, item_id: uuid.UUID, *, expected_version: int | None = None) -> bool:
        async with self._lock:
            rec = self._items.get(item_id)
            if rec is None or rec.owner_id != owner_id:
                return False
            if expected_version is not None and rec.version != expected_version:
                raise VersionConflictError
            del self._items[item_id]
            return True

    def _ensure_unique(self, owner_id: str, name: str, exclude: uuid.UUID | None) -> None:
        if any(r.owner_id == owner_id and r.name == name and r.id != exclude for r in self._items.values()):
            raise DuplicateItemError(name)


def get_item_repository(request: Request) -> ItemRepository:
    """既定のリポジトリ（app.state.item_repository）。差し替えは app.dependency_overrides[get_item_repository]。"""
    repo = getattr(request.app.state, "item_repository", None)
    if repo is None:
        raise RuntimeError("app.state.item_repository が未設定（lifespan で用意するか dependency_overrides で差し替える）")
    return repo


# --- カーソルと ETag ----------------------------------------------------------------------------


def encode_cursor(rec: ItemRecord) -> str:
    raw = json.dumps([rec.created_at.isoformat(), str(rec.id)], separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str) -> Cursor:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        ts, item_id = json.loads(raw)
        parsed = datetime.fromisoformat(ts)
        if parsed.tzinfo is None:
            raise ValueError("タイムゾーンがない")
        return parsed, uuid.UUID(item_id)
    except (binascii.Error, ValueError, TypeError, UnicodeDecodeError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="cursor が不正") from None


def etag_of(rec: ItemRecord) -> str:
    return f'"{rec.version}"'


def parse_if_match(value: str | None) -> int | None:
    """If-Match: "3" / W/"3" → 3。* や未指定は None（版を確かめない）。"""
    if value is None or value.strip() == "*":
        return None
    v = value.strip().removeprefix("W/").strip('"')
    if not v.isdigit():
        raise HTTPException(status.HTTP_412_PRECONDITION_FAILED, detail="If-Match の値が不正")
    return int(v)


# --- ルーター -----------------------------------------------------------------------------------


def create_items_router(*, get_owner_id: Callable[..., Any], prefix: str = "/items", tags: list[str] | None = None,
                        require_if_match: bool = False) -> APIRouter:
    """items の CRUD ルーターを作る。get_owner_id は所有者 ID（str）を返す依存（未認証なら 401 を投げる）。"""
    router = APIRouter(prefix=prefix, tags=tags or ["items"])
    Owner = Annotated[str, Depends(get_owner_id)]
    Repo = Annotated[ItemRepository, Depends(get_item_repository)]
    IfMatch = Annotated[str | None, Header(alias="If-Match")]

    def expected_version(if_match: str | None) -> int | None:
        if require_if_match and if_match is None:
            raise HTTPException(status.HTTP_428_PRECONDITION_REQUIRED, detail="If-Match ヘッダーが必要")
        return parse_if_match(if_match)

    def not_found() -> HTTPException:
        return HTTPException(status.HTTP_404_NOT_FOUND, detail="item が見つからない")

    @router.get("", response_model=ItemPage, summary="一覧（カーソルのページング）")
    async def list_items(owner: Owner, repo: Repo,
                         limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = 20,
                         cursor: Annotated[str | None, Query(max_length=512)] = None,
                         status_: Annotated[ItemStatus | None, Query(alias="status")] = None) -> ItemPage:
        after = decode_cursor(cursor) if cursor else None
        rows = await repo.list(owner, limit=limit + 1, after=after, status=status_)  # 1 件多く取って次の有無を知る
        page = rows[:limit]
        next_cursor = encode_cursor(page[-1]) if len(rows) > limit else None
        return ItemPage(items=[ItemRead.model_validate(r) for r in page], next_cursor=next_cursor)

    @router.post("", response_model=ItemRead, status_code=status.HTTP_201_CREATED, summary="作成",
                 responses={409: {"description": "同名の item がある"}})
    async def create_item(body: ItemCreate, owner: Owner, repo: Repo, request: Request, response: Response) -> ItemRead:
        try:
            rec = await repo.create(owner, body)
        except DuplicateItemError:
            raise HTTPException(status.HTTP_409_CONFLICT, detail="同じ名前の item がすでにある") from None
        response.headers["Location"] = str(request.url_for("get_item", item_id=str(rec.id)))
        response.headers["ETag"] = etag_of(rec)
        return ItemRead.model_validate(rec)

    @router.get("/{item_id}", response_model=ItemRead, name="get_item", summary="1 件取得",
                responses={404: {"description": "見つからない"}})
    async def get_item(item_id: uuid.UUID, owner: Owner, repo: Repo, response: Response) -> ItemRead:
        rec = await repo.get(owner, item_id)
        if rec is None:
            raise not_found()
        response.headers["ETag"] = etag_of(rec)
        return ItemRead.model_validate(rec)

    @router.patch("/{item_id}", response_model=ItemRead, summary="部分更新",
                  responses={404: {"description": "見つからない"}, 409: {"description": "同名の item がある"},
                             412: {"description": "If-Match の版が古い"}})
    async def update_item(item_id: uuid.UUID, body: ItemUpdate, owner: Owner, repo: Repo, response: Response,
                          if_match: IfMatch = None) -> ItemRead:
        try:
            rec = await repo.update(owner, item_id, body.changes(), expected_version=expected_version(if_match))
        except DuplicateItemError:
            raise HTTPException(status.HTTP_409_CONFLICT, detail="同じ名前の item がすでにある") from None
        except VersionConflictError:
            raise HTTPException(status.HTTP_412_PRECONDITION_FAILED, detail="他の更新が先に入った。読み直してから更新する") from None
        if rec is None:
            raise not_found()
        response.headers["ETag"] = etag_of(rec)
        return ItemRead.model_validate(rec)

    @router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT, summary="削除",
                   responses={404: {"description": "見つからない"}, 412: {"description": "If-Match の版が古い"}})
    async def delete_item(item_id: uuid.UUID, owner: Owner, repo: Repo, if_match: IfMatch = None) -> Response:
        try:
            deleted = await repo.delete(owner, item_id, expected_version=expected_version(if_match))
        except VersionConflictError:
            raise HTTPException(status.HTTP_412_PRECONDITION_FAILED, detail="他の更新が先に入った") from None
        if not deleted:
            raise not_found()
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router
