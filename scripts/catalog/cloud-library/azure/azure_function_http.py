"""Azure Functions（Python v2 プログラミングモデル）の HTTP API を Blueprint で書く。

- ``func.Blueprint`` に関数を定義し、function_app.py 側で ``app.register_functions(bp)`` する（ファイルを分けられる）。
- JSON の検証（Content-Type・サイズ・形式・項目）と、エラーは RFC 9457 の problem+json で返す。
- ルートパラメーター（``orders/{order_id}``）は ``req.route_params`` から取り、形式を検証する。
- auth_level: ヘルスチェックは ANONYMOUS、業務 API は FUNCTION（関数キー）。本番は Easy Auth / APIM の背後に置くとよい。
- 想定外の例外は 500 の problem にして、スタックトレースは返さずログにだけ出す。

保存先は OrderStore（プロトコル）で差し替える。既定はメモリ上の辞書（サンプル用）。実運用は Cosmos DB などに。
"""
import json
import logging
import re
import uuid
from collections.abc import Callable
from typing import Any, Optional, Protocol

import azure.functions as func

log = logging.getLogger(__name__)
bp = func.Blueprint()

MAX_BODY_BYTES = 256 * 1024
MAX_ITEMS = 100
_ORDER_ID = re.compile(r"^[0-9a-f]{32}$")
_SKU = re.compile(r"^[A-Z0-9][A-Z0-9-]{0,39}$")


class OrderStore(Protocol):
    def get(self, order_id: str) -> Optional[dict[str, Any]]: ...
    def put(self, order: dict[str, Any]) -> None: ...


class InMemoryOrderStore:
    def __init__(self) -> None:
        self._data: dict[str, dict[str, Any]] = {}

    def get(self, order_id: str) -> Optional[dict[str, Any]]:
        return self._data.get(order_id)

    def put(self, order: dict[str, Any]) -> None:
        self._data[order["id"]] = order


_store: OrderStore = InMemoryOrderStore()


def set_order_store(store: OrderStore) -> None:
    """保存先を差し替える（function_app.py の起動時やテストで呼ぶ）。"""
    global _store
    _store = store


def json_response(body: Any, status_code: int = 200, headers: Optional[dict[str, str]] = None) -> func.HttpResponse:
    return func.HttpResponse(
        json.dumps(body, ensure_ascii=False), status_code=status_code, mimetype="application/json",
        charset="utf-8", headers=headers,
    )


def problem(status: int, title: str, detail: Optional[str] = None, **extensions: Any) -> func.HttpResponse:
    """application/problem+json（type は about:blank、title は人が読む短い説明）。"""
    body: dict[str, Any] = {"type": "about:blank", "title": title, "status": status}
    if detail:
        body["detail"] = detail
    body.update(extensions)
    return func.HttpResponse(
        json.dumps(body, ensure_ascii=False), status_code=status, mimetype="application/problem+json", charset="utf-8"
    )


class BadRequest(Exception):
    def __init__(self, status: int, title: str, detail: Optional[str] = None, errors: Optional[list[dict[str, str]]] = None):
        super().__init__(title)
        self.status, self.title, self.detail, self.errors = status, title, detail, errors


def read_json(req: func.HttpRequest) -> Any:
    """本文を JSON として読む。Content-Type・サイズ・構文を確かめ、問題があれば BadRequest。"""
    ctype = (req.headers.get("content-type") or "").split(";")[0].strip().lower()
    if ctype != "application/json" and not ctype.endswith("+json"):
        raise BadRequest(415, "Content-Type は application/json にしてください")
    body = req.get_body()
    if len(body) > MAX_BODY_BYTES:
        raise BadRequest(413, "本文が大きすぎます", f"上限は {MAX_BODY_BYTES} バイトです")
    try:
        return json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise BadRequest(400, "本文が JSON として読めません") from None


def validate_order(data: Any) -> dict[str, Any]:
    """注文の入力を検証して正規化する。項目ごとのエラーは 422 にまとめて返す。"""
    if not isinstance(data, dict):
        raise BadRequest(422, "入力が不正です", errors=[{"field": "", "message": "オブジェクトにしてください"}])
    errors: list[dict[str, str]] = []
    customer = data.get("customerId")
    if not isinstance(customer, str) or not customer.strip() or len(customer) > 64:
        errors.append({"field": "customerId", "message": "1〜64 文字の文字列にしてください"})
    items = data.get("items")
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_ITEMS:
        errors.append({"field": "items", "message": f"1〜{MAX_ITEMS} 件の配列にしてください"})
        items = []
    clean: list[dict[str, Any]] = []
    for i, it in enumerate(items):
        sku = it.get("sku") if isinstance(it, dict) else None
        qty = it.get("quantity") if isinstance(it, dict) else None
        if not isinstance(sku, str) or not _SKU.match(sku):
            errors.append({"field": f"items[{i}].sku", "message": "英大文字・数字・ハイフンの 1〜40 文字にしてください"})
        if not isinstance(qty, int) or isinstance(qty, bool) or not 1 <= qty <= 1000:
            errors.append({"field": f"items[{i}].quantity", "message": "1〜1000 の整数にしてください"})
        clean.append({"sku": sku, "quantity": qty})
    if errors:
        raise BadRequest(422, "入力が不正です", errors=errors)
    return {"customerId": customer.strip(), "items": clean}  # type: ignore[union-attr]


def _run(handler: Callable[[func.HttpRequest], func.HttpResponse], req: func.HttpRequest) -> func.HttpResponse:
    try:
        return handler(req)
    except BadRequest as e:
        extra = {"errors": e.errors} if e.errors else {}
        return problem(e.status, e.title, e.detail, **extra)
    except Exception:  # noqa: BLE001
        log.exception("想定外のエラー: %s %s", req.method, req.url)
        return problem(500, "サーバーでエラーが発生しました")


def _create_order(req: func.HttpRequest) -> func.HttpResponse:
    order = {"id": uuid.uuid4().hex, "status": "accepted", **validate_order(read_json(req))}
    _store.put(order)
    return json_response(order, 201, headers={"Location": f"/api/orders/{order['id']}"})


def _get_order(req: func.HttpRequest) -> func.HttpResponse:
    order_id = req.route_params.get("order_id", "")
    if not _ORDER_ID.match(order_id):
        raise BadRequest(400, "order_id の形式が不正です")
    order = _store.get(order_id)
    if order is None:
        return problem(404, "注文が見つかりません", f"order_id={order_id}")
    return json_response(order)


@bp.function_name("Health")
@bp.route(route="health", methods=[func.HttpMethod.GET], auth_level=func.AuthLevel.ANONYMOUS)
def health(req: func.HttpRequest) -> func.HttpResponse:
    """死活監視用（App Service の正常性チェックや APIM から叩く）。依存先は確認しない軽い応答にする。"""
    return json_response({"status": "ok"}, headers={"Cache-Control": "no-store"})


@bp.function_name("CreateOrder")
@bp.route(route="orders", methods=[func.HttpMethod.POST], auth_level=func.AuthLevel.FUNCTION)
def create_order(req: func.HttpRequest) -> func.HttpResponse:
    return _run(_create_order, req)


@bp.function_name("GetOrder")
@bp.route(route="orders/{order_id}", methods=[func.HttpMethod.GET], auth_level=func.AuthLevel.FUNCTION)
def get_order(req: func.HttpRequest) -> func.HttpResponse:
    return _run(_get_order, req)
