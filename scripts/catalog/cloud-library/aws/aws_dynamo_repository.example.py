"""使用例: テーブル orders（PK: tenantId / SK: orderId）。

IAM ロールに dynamodb:GetItem / PutItem / UpdateItem / DeleteItem / Query / BatchWriteItem（トランザクションは対象テーブルの各権限）を付ける。
"""
import os
from decimal import Decimal

from aws_dynamo_repository import DynamoConflictError, DynamoRepository, create_table

orders = DynamoRepository(create_table(os.environ.get("TABLE_NAME", "orders")), "tenantId", "orderId")

orders.create({"tenantId": "t1", "orderId": "2026-11-28#0001", "status": "new", "total": Decimal("1200")})

# 取り直し → 更新を、競合したら数回やり直す
for _ in range(3):
    cur = orders.get({"tenantId": "t1", "orderId": "2026-11-28#0001"}, consistent=True)
    if cur is None:
        break
    try:
        orders.update(cur, {"status": "paid"}, int(cur["version"]))
        break
    except DynamoConflictError:
        continue

# API の ?cursor= にそのまま使えるトークンでページング
cursor = None
while True:
    items, cursor = orders.query_page("t1", limit=50, sort_key_begins_with="2026-11", newest_first=True, next_token=cursor)
    print(len(items))
    if not cursor:
        break

# 注文を作りつつ在庫を減らす（全部成功か全部失敗）
orders.transact_write(
    [
        {"Put": {"Item": {"tenantId": "t1", "orderId": "2026-11-28#0002", "status": "new", "total": Decimal("500"), "version": 1},
                 "ConditionExpression": "attribute_not_exists(tenantId)"}},
        {"Update": {"TableName": "stock", "Key": {"sku": "A-1"}, "UpdateExpression": "SET qty = qty - :n",
                    "ConditionExpression": "qty >= :n", "ExpressionAttributeValues": {":n": 1}}},
    ],
    client_request_token="order-2026-11-28-0002",
)

orders.batch_put({"tenantId": "t1", "orderId": f"import#{n:04d}", "status": "imported", "version": 1} for n in range(100))
