"""aws_dynamo_repository のテスト。Table の meta.client に botocore の Stubber を付け、本物の入出力の形で確かめる。

期待する引数は Table に渡す Python の型、積む応答は DynamoDB の AttributeValue 形式（resource が変換する）。
"""
from __future__ import annotations

from decimal import Decimal

import boto3
import pytest
from botocore.stub import ANY, Stubber

from aws_dynamo_repository import DynamoConflictError, DynamoRepository, decode_page_token, encode_page_token, create_table


@pytest.fixture()
def table():
    # テスト用のダミー資格情報（Stubber が応答するので送信はされない）
    r = boto3.resource("dynamodb", region_name="ap-northeast-1", aws_access_key_id="AKIDTESTONLY", aws_secret_access_key="test-only-secret")
    return r.Table("items")


@pytest.fixture()
def repo(table):
    return DynamoRepository(table, "tenant", "id")


def test_get_と_無い項目(table, repo):
    with Stubber(table.meta.client) as st:
        st.add_response("get_item", {"Item": {"tenant": {"S": "t1"}, "id": {"S": "a"}, "version": {"N": "1"}}}, {"TableName": "items", "Key": {"tenant": "t1", "id": "a"}, "ConsistentRead": True})
        st.add_response("get_item", {}, {"TableName": "items", "Key": {"tenant": "t1", "id": "zz"}, "ConsistentRead": False})
        assert repo.get({"tenant": "t1", "id": "a"}, consistent=True) == {"tenant": "t1", "id": "a", "version": Decimal(1)}
        assert repo.get({"tenant": "t1", "id": "zz"}) is None
    with pytest.raises(KeyError):
        repo.get({"tenant": "t1"})


def test_create_は作成のみ(table, repo):
    expected = {"TableName": "items", "Item": {"tenant": "t1", "id": "a", "name": "A", "version": 1}, "ConditionExpression": "attribute_not_exists(#pk)", "ExpressionAttributeNames": {"#pk": "tenant"}}
    with Stubber(table.meta.client) as st:
        st.add_response("put_item", {}, expected)
        st.add_client_error("put_item", service_error_code="ConditionalCheckFailedException", http_status_code=400, expected_params=expected)
        assert repo.create({"tenant": "t1", "id": "a", "name": "A"})["version"] == 1
        with pytest.raises(DynamoConflictError):
            repo.create({"tenant": "t1", "id": "a", "name": "A"})


def test_update_は楽観ロックで_SET_して_version_を上げる(table, repo):
    expected = {
        "TableName": "items", "Key": {"tenant": "t1", "id": "a"},
        "UpdateExpression": "SET #f0 = :f0, #ver = #ver + :one", "ConditionExpression": "#ver = :expected",
        "ExpressionAttributeNames": {"#ver": "version", "#f0": "name"}, "ExpressionAttributeValues": {":expected": 1, ":one": 1, ":f0": "B"},
        "ReturnValues": "ALL_NEW", "ReturnValuesOnConditionCheckFailure": "ALL_OLD",
    }
    with Stubber(table.meta.client) as st:
        st.add_response("update_item", {"Attributes": {"tenant": {"S": "t1"}, "id": {"S": "a"}, "name": {"S": "B"}, "version": {"N": "2"}}}, expected)
        st.add_client_error("update_item", service_error_code="ConditionalCheckFailedException", http_status_code=400, modeled_fields={"Item": {"version": {"N": "2"}}})
        st.add_client_error("update_item", service_error_code="ConditionalCheckFailedException", http_status_code=400)
        assert repo.update({"tenant": "t1", "id": "a"}, {"name": "B"}, 1)["version"] == 2
        with pytest.raises(DynamoConflictError) as ei:
            repo.update({"tenant": "t1", "id": "a"}, {"name": "C"}, 1)
        assert ei.value.current_version == 2
        with pytest.raises(DynamoConflictError, match="項目がありません"):
            repo.update({"tenant": "t1", "id": "none"}, {"name": "x"}, 1)
    with pytest.raises(ValueError):
        repo.update({"tenant": "t1", "id": "a"}, {"version": 9}, 1)


def test_delete_の条件(table, repo):
    with Stubber(table.meta.client) as st:
        st.add_client_error("delete_item", service_error_code="ConditionalCheckFailedException", http_status_code=400)
        st.add_response("delete_item", {}, {"TableName": "items", "Key": {"tenant": "t1", "id": "a"}})
        with pytest.raises(DynamoConflictError):
            repo.delete({"tenant": "t1", "id": "a"}, expected_version=5)
        repo.delete({"tenant": "t1", "id": "a"})


def test_query_page_はトークンで続きを取る(table, repo):
    with Stubber(table.meta.client) as st:
        st.add_response(
            "query",
            {"Items": [{"tenant": {"S": "t1"}, "id": {"S": "o#1"}}], "LastEvaluatedKey": {"tenant": {"S": "t1"}, "id": {"S": "o#1"}}},
            {"TableName": "items", "KeyConditionExpression": "#pk = :pk AND begins_with(#sk, :skp)", "ExpressionAttributeNames": {"#pk": "tenant", "#sk": "id"},
             "ExpressionAttributeValues": {":pk": "t1", ":skp": "o#"}, "Limit": 1, "ScanIndexForward": False},
        )
        st.add_response(
            "query", {"Items": [{"tenant": {"S": "t1"}, "id": {"S": "o#0"}}]},
            {"TableName": "items", "KeyConditionExpression": ANY, "ExpressionAttributeNames": ANY, "ExpressionAttributeValues": ANY, "Limit": 1, "ScanIndexForward": False,
             "ExclusiveStartKey": {"tenant": "t1", "id": "o#1"}},
        )
        items, token = repo.query_page("t1", limit=1, sort_key_begins_with="o#", newest_first=True)
        assert [i["id"] for i in items] == ["o#1"] and token and "=" not in token
        items2, token2 = repo.query_page("t1", limit=1, sort_key_begins_with="o#", newest_first=True, next_token=token)
        assert [i["id"] for i in items2] == ["o#0"] and token2 is None
    with pytest.raises(ValueError, match="別のパーティション"):
        repo.query_page("t2", next_token=token)


def test_ページトークンは型を保って往復する():
    assert decode_page_token(encode_page_token({"tenant": "t", "n": Decimal(3)})) == {"tenant": "t", "n": Decimal(3)}
    assert encode_page_token(None) is None
    for bad in ("!!!", "W10", ""):
        with pytest.raises(ValueError):
            decode_page_token(bad)


def test_transact_write_の条件不成立(table, repo):
    with Stubber(table.meta.client) as st:
        st.add_client_error(
            "transact_write_items", service_error_code="TransactionCanceledException", http_status_code=400,
            modeled_fields={"CancellationReasons": [{"Code": "None"}, {"Code": "ConditionalCheckFailed"}]},
            expected_params={"TransactItems": [
                {"Put": {"TableName": "items", "Item": {"tenant": "t1", "id": "a"}}},
                {"ConditionCheck": {"TableName": "stock", "Key": {"sku": "A"}, "ConditionExpression": "qty > :z", "ExpressionAttributeValues": {":z": 0}}},
            ], "ClientRequestToken": "req-1"},
        )
        with pytest.raises(DynamoConflictError, match="操作 1 番目"):
            repo.transact_write([
                {"Put": {"Item": {"tenant": "t1", "id": "a"}}},
                {"ConditionCheck": {"TableName": "stock", "Key": {"sku": "A"}, "ConditionExpression": "qty > :z", "ExpressionAttributeValues": {":z": 0}}},
            ], client_request_token="req-1")
    with pytest.raises(ValueError):
        repo.transact_write([])


def test_batch_put_は25件ずつ送り_UnprocessedItems_を再送する(table, repo):
    items = [{"tenant": "t1", "id": f"i{n:02d}"} for n in range(30)]
    with Stubber(table.meta.client) as st:
        st.add_response(
            "batch_write_item", {"UnprocessedItems": {"items": [{"PutRequest": {"Item": {"tenant": {"S": "t1"}, "id": {"S": "i24"}}}}]}},
            {"RequestItems": {"items": [{"PutRequest": {"Item": i}} for i in items[:25]]}},
        )
        st.add_response(
            "batch_write_item", {"UnprocessedItems": {}},
            {"RequestItems": {"items": [{"PutRequest": {"Item": i}} for i in [items[24], *items[25:]]]}},  # 未処理分はバッファの先頭に戻ってから後続が足される
        )
        repo.batch_put(items)
        st.assert_no_pending_responses()


def test_create_table_はリージョンが必要(monkeypatch):
    monkeypatch.delenv("AWS_REGION", raising=False)
    with pytest.raises(ValueError):
        create_table("items")
    assert create_table("items", "us-west-2").name == "items"
