import json

import azure.functions as func
import pytest

import azure_function_http as http_mod
from azure_function_http import InMemoryOrderStore, bp, create_order, get_order, health, set_order_store


@pytest.fixture(autouse=True)
def fresh_store():
    set_order_store(InMemoryOrderStore())


def post(body, content_type="application/json"):
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    return func.HttpRequest("POST", "http://localhost/api/orders", headers={"Content-Type": content_type}, body=raw)


def get(order_id):
    return func.HttpRequest("GET", f"http://localhost/api/orders/{order_id}", route_params={"order_id": order_id}, body=b"")


def problem_of(res: func.HttpResponse):
    assert res.mimetype == "application/problem+json"
    return json.loads(res.get_body())


VALID = {"customerId": "c-1", "items": [{"sku": "ABC-1", "quantity": 2}]}


def test_blueprint_registers_routes_and_auth_levels():
    app = func.FunctionApp()
    app.register_functions(bp)
    bindings = {f.get_function_name(): json.loads(f.get_function_json())["bindings"][0] for f in app.get_functions()}
    assert bindings["Health"]["authLevel"] == "ANONYMOUS" and bindings["Health"]["route"] == "health"
    assert bindings["CreateOrder"]["authLevel"] == "FUNCTION" and bindings["CreateOrder"]["methods"] == ["POST"]
    assert bindings["GetOrder"]["route"] == "orders/{order_id}"


def test_health():
    res = health(func.HttpRequest("GET", "http://localhost/api/health", body=b""))
    assert res.status_code == 200 and json.loads(res.get_body()) == {"status": "ok"}


def test_create_then_get():
    res = create_order(post(VALID))
    assert res.status_code == 201
    order = json.loads(res.get_body())
    assert res.headers["Location"] == f"/api/orders/{order['id']}"
    got = get_order(get(order["id"]))
    assert got.status_code == 200 and json.loads(got.get_body())["customerId"] == "c-1"


def test_rejects_wrong_content_type_bad_json_and_large_body():
    assert create_order(post(VALID, content_type="text/plain")).status_code == 415
    p = problem_of(create_order(post(b"{bad")))
    assert p["status"] == 400 and p["type"] == "about:blank"
    big = post(b"[" + b"1," * http_mod.MAX_BODY_BYTES + b"1]")
    assert create_order(big).status_code == 413


def test_validation_errors_are_listed_per_field():
    res = create_order(post({"customerId": "", "items": [{"sku": "bad sku", "quantity": 0}, {"sku": "OK", "quantity": True}]}))
    p = problem_of(res)
    assert res.status_code == 422
    assert {e["field"] for e in p["errors"]} == {"customerId", "items[0].sku", "items[0].quantity", "items[1].quantity"}
    assert create_order(post([1, 2])).status_code == 422


def test_get_validates_route_param_and_returns_404():
    assert problem_of(get_order(get("../etc")))["status"] == 400
    assert problem_of(get_order(get("0" * 32)))["status"] == 404


def test_unexpected_error_is_500_without_details():
    class Broken(InMemoryOrderStore):
        def put(self, order):
            raise RuntimeError("secret connection detail")

    set_order_store(Broken())
    res = create_order(post(VALID))
    assert res.status_code == 500 and b"secret" not in res.get_body()
