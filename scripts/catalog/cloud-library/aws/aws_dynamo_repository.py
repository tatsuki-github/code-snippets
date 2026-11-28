"""Amazon DynamoDB のリポジトリ（boto3.resource の Table・公式 SDK 版）。

資格情報は既定のチェーン（IAM ロール）。Table を使うので項目は Python の型のまま読み書きできる
（数値は Decimal で返る。float は書けないので Decimal で渡す）。
提供: get・作成のみの put（attribute_not_exists）・バージョン属性での楽観ロック更新（ConditionalCheckFailedException →
DynamoConflictError）・削除・query のページング（LastEvaluatedKey を base64url のトークンに）・transact_write_items・
batch_writer（25 件ずつ・UnprocessedItems の再送は boto3 の BatchWriter が行う）。スロットリングの再試行は botocore に任せる。
"""
from __future__ import annotations

import base64
import json
import os
from decimal import Decimal
from typing import Any, Iterable, Mapping, Optional, Union

import boto3
from boto3.dynamodb.types import TypeDeserializer, TypeSerializer
from botocore.config import Config
from botocore.exceptions import ClientError

KeyValue = Union[str, int, Decimal]
_ser, _de = TypeSerializer(), TypeDeserializer()


def create_table(table_name: str, region: Optional[str] = None) -> Any:
    """リージョンは引数か AWS_REGION。boto3.resource('dynamodb').Table を返す。"""
    region = region or os.environ.get("AWS_REGION")
    if not region:
        raise ValueError("リージョンを引数か環境変数 AWS_REGION で指定してください")
    return boto3.resource("dynamodb", region_name=region, config=Config(retries={"mode": "standard"})).Table(table_name)


class DynamoConflictError(Exception):
    """条件付き書き込みの失敗（作成済み・バージョン不一致・トランザクション内の条件不成立）。取り直して再実行する。"""

    def __init__(self, message: str, current_version: Optional[int] = None) -> None:
        super().__init__(message)
        self.current_version = current_version


def encode_page_token(last_key: Optional[Mapping[str, Any]]) -> Optional[str]:
    """LastEvaluatedKey → 不透明なトークン（型を保つため DynamoDB の AttributeValue 形式で JSON にする）。署名はしない。"""
    if not last_key:
        return None
    raw = json.dumps({k: _ser.serialize(v) for k, v in last_key.items()}, separators=(",", ":"))
    return base64.urlsafe_b64encode(raw.encode("utf-8")).decode("ascii").rstrip("=")


def decode_page_token(token: str) -> dict[str, Any]:
    try:
        raw = json.loads(base64.urlsafe_b64decode(token + "=" * (-len(token) % 4)).decode("utf-8"))
        if isinstance(raw, dict) and raw:
            return {k: _de.deserialize(v) for k, v in raw.items()}
    except (ValueError, TypeError, AttributeError, KeyError):
        pass
    raise ValueError("ページトークンが不正です")


def _code(e: ClientError) -> str:
    return str(e.response.get("Error", {}).get("Code", ""))


def _as_int(v: Any) -> Optional[int]:
    if isinstance(v, Mapping) and "N" in v:  # 例外に付く Item は AttributeValue のまま届く
        return int(v["N"])
    if isinstance(v, (int, Decimal)):
        return int(v)
    return None


class DynamoRepository:
    """1 つのテーブルに対する CRUD。table は boto3.resource('dynamodb').Table(...)（テストでは table.meta.client に Stubber）。"""

    def __init__(self, table: Any, partition_key: str, sort_key: Optional[str] = None, version_attribute: str = "version") -> None:
        self.table = table
        self.pk = partition_key
        self.sk = sort_key
        self.ver = version_attribute

    def _key(self, item: Mapping[str, Any]) -> dict[str, KeyValue]:
        out: dict[str, KeyValue] = {}
        for name in (self.pk, self.sk):
            if name is None:
                continue
            if name not in item:
                raise KeyError(f"キー属性 {name} がありません")
            out[name] = item[name]
        return out

    def get(self, key: Mapping[str, Any], *, consistent: bool = False) -> Optional[dict[str, Any]]:
        """1 件取得。無ければ None。直後の読み取りで最新が必要なら consistent=True（読み込み容量 2 倍）。"""
        res = self.table.get_item(Key=self._key(key), ConsistentRead=consistent)
        return res.get("Item")

    def create(self, item: Mapping[str, Any]) -> dict[str, Any]:
        """作成のみ。同じキーがあれば DynamoConflictError。バージョンは 1 から始める。"""
        row = {**item, self.ver: 1}
        try:
            self.table.put_item(Item=row, ConditionExpression="attribute_not_exists(#pk)", ExpressionAttributeNames={"#pk": self.pk})
        except ClientError as e:
            if _code(e) == "ConditionalCheckFailedException":
                raise DynamoConflictError("同じキーの項目が既にあります") from None
            raise
        return row

    def update(self, key: Mapping[str, Any], changes: Mapping[str, Any], expected_version: int) -> dict[str, Any]:
        """expected_version と一致するときだけ changes を SET し、バージョンを +1 する（楽観ロック）。"""
        names: dict[str, str] = {"#ver": self.ver}
        values: dict[str, Any] = {":expected": expected_version, ":one": 1}
        sets: list[str] = []
        for i, (name, value) in enumerate(changes.items()):
            if name in (self.pk, self.sk, self.ver):
                raise ValueError(f"{name} は更新できません")
            names[f"#f{i}"] = name
            values[f":f{i}"] = value
            sets.append(f"#f{i} = :f{i}")
        try:
            res = self.table.update_item(
                Key=self._key(key),
                UpdateExpression="SET " + ", ".join([*sets, "#ver = #ver + :one"]),
                ConditionExpression="#ver = :expected",
                ExpressionAttributeNames=names,
                ExpressionAttributeValues=values,
                ReturnValues="ALL_NEW",
                ReturnValuesOnConditionCheckFailure="ALL_OLD",  # 失敗時に今の値が付く（追加の読み取り不要）
            )
        except ClientError as e:
            if _code(e) == "ConditionalCheckFailedException":
                current = _as_int((e.response.get("Item") or {}).get(self.ver))
                msg = f"バージョンが一致しません（期待 {expected_version}・現在 {current}）" if current is not None else "項目がありません"
                raise DynamoConflictError(msg, current) from None
            raise
        return res["Attributes"]

    def delete(self, key: Mapping[str, Any], *, expected_version: Optional[int] = None) -> None:
        """削除。expected_version を渡すとそのバージョンのときだけ消す。"""
        extra: dict[str, Any] = {}
        if expected_version is not None:
            extra = {"ConditionExpression": "#ver = :expected", "ExpressionAttributeNames": {"#ver": self.ver}, "ExpressionAttributeValues": {":expected": expected_version}}
        try:
            self.table.delete_item(Key=self._key(key), **extra)
        except ClientError as e:
            if _code(e) == "ConditionalCheckFailedException":
                raise DynamoConflictError("バージョンが一致しないため削除しませんでした") from None
            raise

    def query_page(
        self,
        partition_value: KeyValue,
        *,
        limit: int = 50,
        next_token: Optional[str] = None,
        sort_key_begins_with: Optional[str] = None,
        newest_first: bool = False,
        index_name: Optional[str] = None,
    ) -> tuple[list[dict[str, Any]], Optional[str]]:
        """パーティション内を 1 ページ取得し、(items, next_token) を返す。Limit は「評価する件数」（フィルターで減ることがある）。"""
        names = {"#pk": self.pk}
        values: dict[str, Any] = {":pk": partition_value}
        cond = "#pk = :pk"
        if sort_key_begins_with is not None:
            if not self.sk:
                raise ValueError("ソートキーの無いテーブルです")
            names["#sk"] = self.sk
            values[":skp"] = sort_key_begins_with
            cond += " AND begins_with(#sk, :skp)"
        params: dict[str, Any] = {
            "KeyConditionExpression": cond, "ExpressionAttributeNames": names, "ExpressionAttributeValues": values,
            "Limit": max(1, min(limit, 1000)), "ScanIndexForward": not newest_first,
        }
        if index_name:
            params["IndexName"] = index_name
        if next_token:
            start = decode_page_token(next_token)
            # トークンは署名していないので、別のパーティションを覗かれないよう一致を確かめる
            if start.get(self.pk) != partition_value:
                raise ValueError("ページトークンが別のパーティションのものです")
            params["ExclusiveStartKey"] = start
        res = self.table.query(**params)
        return res.get("Items", []), encode_page_token(res.get("LastEvaluatedKey"))

    def transact_write(self, operations: list[dict[str, Any]], client_request_token: Optional[str] = None) -> None:
        """最大 100 操作をまとめて全部成功か全部失敗に。TableName を省いた操作はこのテーブルに向ける。"""
        if not 1 <= len(operations) <= 100:
            raise ValueError("transact_write_items は 1〜100 操作です")
        items = []
        for op in operations:
            ((kind, body),) = op.items()
            items.append({kind: {"TableName": self.table.name, **body}})
        params: dict[str, Any] = {"TransactItems": items}
        if client_request_token:
            params["ClientRequestToken"] = client_request_token  # 10 分間は同じ要求の再送が冪等になる
        try:
            self.table.meta.client.transact_write_items(**params)
        except ClientError as e:
            reasons = e.response.get("CancellationReasons") or []
            failed = [i for i, r in enumerate(reasons) if r.get("Code") == "ConditionalCheckFailed"]
            if _code(e) == "TransactionCanceledException" and failed:
                raise DynamoConflictError(f"トランザクションの条件が成り立ちませんでした（操作 {', '.join(map(str, failed))} 番目）") from None
            raise

    def batch_put(self, items: Iterable[Mapping[str, Any]]) -> None:
        """まとめて書き込む（条件なし・上書き）。同じキーが重なれば後勝ち（重複キーは BatchWriteItem がエラーにするため）。"""
        with self.table.batch_writer(overwrite_by_pkeys=[k for k in (self.pk, self.sk) if k]) as batch:
            for item in items:
                batch.put_item(Item=dict(item))

    def batch_delete(self, keys: Iterable[Mapping[str, Any]]) -> None:
        with self.table.batch_writer(overwrite_by_pkeys=[k for k in (self.pk, self.sk) if k]) as batch:
            for key in keys:
                batch.delete_item(Key=self._key(key))
