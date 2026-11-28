"""gcp_firestore_repository の使用例（ADC。データベースが (default) 以外なら database を渡す）。"""
import os
from dataclasses import dataclass
from typing import Any

from google.cloud import firestore

from gcp_firestore_repository import DocumentAlreadyExistsError, FirestoreRepository, StaleDocumentError

client = firestore.Client(project=os.environ.get("GOOGLE_CLOUD_PROJECT"), database=os.environ.get("FIRESTORE_DATABASE", "(default)"))


@dataclass(frozen=True)
class Order:
    customer_id: str
    total: int
    status: str = "new"


def order_from_dict(d: dict[str, Any], doc_id: str) -> Order:
    if not isinstance(d.get("customerId"), str) or not isinstance(d.get("total"), int):
        raise ValueError(f"orders/{doc_id} の形が不正です")
    return Order(customer_id=d["customerId"], total=d["total"], status=str(d.get("status", "new")))


orders = FirestoreRepository(client, "orders", from_dict=order_from_dict, to_dict=lambda o: {"customerId": o.customer_id, "total": o.total, "status": o.status})

try:
    orders.create("o-1001", Order("c-1", 3200))
except DocumentAlreadyExistsError:
    pass  # 二重登録を防ぐ

cur = orders.get("o-1001")
if cur is not None:
    try:
        orders.update("o-1001", {"status": "paid"}, cur.update_time)
    except StaleDocumentError:
        print("他で更新されたので読み直してください")

# トランザクション（fn は再実行され得るので純粋に）
orders.mutate("o-1001", lambda o: Order(o.customer_id, o.total, "shipped") if o and o.status == "paid" else None)

page = orders.list_page(order_by="total", descending=True, page_size=20)
print([d.id for d in page.items], page.next_cursor)
orders.set_many([("o-2001", Order("c-2", 500))])
client.close()
