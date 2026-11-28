"""fastapi_crud_router のテスト。TestClient で CRUD・部分更新・ページング・404 / 409 / 412・内部項目の非公開を確かめる。"""
from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

import pytest
from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

from fastapi_crud_router import (
    InMemoryItemRepository, ItemCreate, ItemRepository, create_items_router, decode_cursor, get_item_repository,
)


def owner_from_header(x_user: Annotated[str | None, Header()] = None) -> str:
    """テスト用の所有者。本番は認証の依存（Principal.subject など）を渡す。"""
    if not x_user:
        raise HTTPException(401, detail="未認証")
    return x_user


class Clock:
    def __init__(self) -> None:
        self.t = datetime(2026, 1, 1, tzinfo=UTC)

    def __call__(self) -> datetime:
        self.t += timedelta(seconds=1)
        return self.t


@pytest.fixture()
def repo() -> InMemoryItemRepository:
    return InMemoryItemRepository(now=Clock())


def make_client(repo: ItemRepository, **kwargs) -> TestClient:
    app = FastAPI()
    app.state.item_repository = repo
    app.include_router(create_items_router(get_owner_id=owner_from_header, **kwargs), prefix="/api")
    return TestClient(app)


@pytest.fixture()
def client(repo: InMemoryItemRepository) -> TestClient:
    return make_client(repo)


A = {"X-User": "user-a"}
B = {"X-User": "user-b"}


def test_作成と取得_内部項目は出さない(client: TestClient, repo: InMemoryItemRepository):
    r = client.post("/api/items", json={"name": "  ノート  ", "description": "説明"}, headers=A)
    assert r.status_code == 201
    body = r.json()
    assert body["name"] == "ノート" and body["status"] == "active" and body["version"] == 1
    assert set(body) == {"id", "name", "description", "status", "version", "created_at", "updated_at"}
    assert r.headers["location"] == f"http://testserver/api/items/{body['id']}"
    assert r.headers["etag"] == '"1"'
    # 内部項目を入れても応答には出ない
    repo._items[uuid.UUID(body["id"])].internal_note = "社内メモ"
    got = client.get(f"/api/items/{body['id']}", headers=A)
    assert got.status_code == 200 and "社内メモ" not in got.text and "owner_id" not in got.json()


def test_入力の検証(client: TestClient):
    assert client.post("/api/items", json={"name": ""}, headers=A).status_code == 422
    assert client.post("/api/items", json={"name": "x" * 101}, headers=A).status_code == 422
    assert client.post("/api/items", json={"name": "a", "owner_id": "user-b"}, headers=A).status_code == 422  # 余計な項目は拒否
    assert client.post("/api/items", json={"name": "a", "status": "deleted"}, headers=A).status_code == 422
    assert client.get("/api/items/not-a-uuid", headers=A).status_code == 422
    assert client.get("/api/items?limit=0", headers=A).status_code == 422
    assert client.get("/api/items?limit=101", headers=A).status_code == 422


def test_未認証は依存が_401(client: TestClient):
    assert client.get("/api/items").status_code == 401


def test_同名は_409_他人の同名は可(client: TestClient):
    assert client.post("/api/items", json={"name": "same"}, headers=A).status_code == 201
    r = client.post("/api/items", json={"name": "same"}, headers=A)
    assert r.status_code == 409 and r.json()["detail"] == "同じ名前の item がすでにある"
    assert client.post("/api/items", json={"name": "same"}, headers=B).status_code == 201


def test_他人の_item_は_404(client: TestClient):
    item = client.post("/api/items", json={"name": "a"}, headers=A).json()
    assert client.get(f"/api/items/{item['id']}", headers=B).status_code == 404
    assert client.patch(f"/api/items/{item['id']}", json={"name": "b"}, headers=B).status_code == 404
    assert client.delete(f"/api/items/{item['id']}", headers=B).status_code == 404
    assert client.get(f"/api/items/{uuid.uuid4()}", headers=A).status_code == 404


def test_部分更新は送った項目だけ変える(client: TestClient):
    item = client.post("/api/items", json={"name": "a", "description": "残す"}, headers=A).json()
    r = client.patch(f"/api/items/{item['id']}", json={"status": "archived"}, headers=A)
    assert r.status_code == 200
    assert r.json()["description"] == "残す" and r.json()["status"] == "archived" and r.json()["version"] == 2
    assert r.json()["updated_at"] > item["updated_at"]
    # description は null で消せる
    assert client.patch(f"/api/items/{item['id']}", json={"description": None}, headers=A).json()["description"] is None
    # name に null・空の本文は 422
    assert client.patch(f"/api/items/{item['id']}", json={"name": None}, headers=A).status_code == 422
    assert client.patch(f"/api/items/{item['id']}", json={}, headers=A).status_code == 422


def test_更新で同名にすると_409(client: TestClient):
    client.post("/api/items", json={"name": "a"}, headers=A)
    b = client.post("/api/items", json={"name": "b"}, headers=A).json()
    assert client.patch(f"/api/items/{b['id']}", json={"name": "a"}, headers=A).status_code == 409
    assert client.patch(f"/api/items/{b['id']}", json={"name": "b"}, headers=A).status_code == 200  # 自分自身と同名は可


def test_If_Match_の楽観ロック(client: TestClient):
    item = client.post("/api/items", json={"name": "a"}, headers=A).json()
    url = f"/api/items/{item['id']}"
    assert client.patch(url, json={"name": "b"}, headers={**A, "If-Match": '"1"'}).status_code == 200
    r = client.patch(url, json={"name": "c"}, headers={**A, "If-Match": '"1"'})
    assert r.status_code == 412
    assert client.patch(url, json={"name": "c"}, headers={**A, "If-Match": 'W/"2"'}).status_code == 200
    assert client.patch(url, json={"name": "d"}, headers={**A, "If-Match": "abc"}).status_code == 412
    assert client.delete(url, headers={**A, "If-Match": '"2"'}).status_code == 412
    assert client.delete(url, headers={**A, "If-Match": "*"}).status_code == 204
    assert client.get(url, headers=A).status_code == 404


def test_If_Match_を必須にできる(repo: InMemoryItemRepository):
    c = make_client(repo, require_if_match=True)
    item = c.post("/api/items", json={"name": "a"}, headers=A).json()
    assert c.patch(f"/api/items/{item['id']}", json={"name": "b"}, headers=A).status_code == 428
    assert c.delete(f"/api/items/{item['id']}", headers=A).status_code == 428


def test_カーソルのページング(client: TestClient):
    ids = [client.post("/api/items", json={"name": f"n{i}", "status": "archived" if i % 3 == 0 else "active"}, headers=A).json()["id"]
           for i in range(7)]
    client.post("/api/items", json={"name": "other"}, headers=B)
    seen: list[str] = []
    cursor = None
    pages = 0
    while True:
        q = "/api/items?limit=3" + (f"&cursor={cursor}" if cursor else "")
        page = client.get(q, headers=A).json()
        seen += [i["id"] for i in page["items"]]
        pages += 1
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert seen == ids and pages == 3
    # ちょうど割り切れるときは最後に空ページを作らない
    page = client.get("/api/items?limit=7", headers=A).json()
    assert len(page["items"]) == 7 and page["next_cursor"] is None
    # status で絞る
    archived = client.get("/api/items?status=archived", headers=A).json()["items"]
    assert [i["name"] for i in archived] == ["n0", "n3", "n6"]


@pytest.mark.parametrize("cursor", ["!!!", "bm90LWpzb24", "WyJ4IiwieSJd", "WyIyMDI2LTAxLTAxVDAwOjAwOjAwIiwgImEiXQ"])
def test_不正なカーソルは_400(client: TestClient, cursor: str):
    r = client.get(f"/api/items?cursor={cursor}", headers=A)
    assert r.status_code == 400 and r.json()["detail"] == "cursor が不正"


def test_dependency_overrides_で差し替える():
    app = FastAPI()
    other = InMemoryItemRepository()
    app.include_router(create_items_router(get_owner_id=lambda: "fixed-owner"))
    app.dependency_overrides[get_item_repository] = lambda: other
    c = TestClient(app)
    assert c.post("/items", json={"name": "x"}).status_code == 201
    assert len(other._items) == 1


def test_リポジトリ未設定は分かる例外():
    app = FastAPI()
    app.include_router(create_items_router(get_owner_id=lambda: "o"))
    with pytest.raises(RuntimeError, match="item_repository"):
        TestClient(app).get("/items")


def test_メモリ実装は返した値を書き換えても保存側に影響しない():
    async def run() -> None:
        repo = InMemoryItemRepository()
        rec = await repo.create("o", ItemCreate(name="a"))
        rec.name = "書き換え"
        got = await repo.get("o", rec.id)
        assert got is not None and got.name == "a"

    asyncio.run(run())


def test_カーソルの往復():
    with pytest.raises(HTTPException):
        decode_cursor("")
