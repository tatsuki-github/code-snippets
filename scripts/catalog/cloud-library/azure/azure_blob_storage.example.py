"""Blob Storage をマネージド ID / az login で使う例（アカウントキー・接続文字列・SAS の埋め込みなし）。

前提: 実行する ID に「ストレージ BLOB データ共同作成者」をストレージアカウント（またはコンテナー）単位で割り当てる。
環境変数: STORAGE_ACCOUNT（アカウント名）、STORAGE_CONTAINER。
"""
import json
import os
from datetime import timedelta

from azure.identity import DefaultAzureCredential

from azure_blob_storage import BlobAlreadyExistsError, BlobStore, create_blob_service_client

credential = DefaultAzureCredential()
service = create_blob_service_client(os.environ["STORAGE_ACCOUNT"], credential)  # プロセスで 1 つ
store = BlobStore(service, os.environ["STORAGE_CONTAINER"])

try:
    store.upload("reports/2026-11.json", json.dumps({"total": 42}), content_type="application/json")
except BlobAlreadyExistsError:
    print("既にあるので上書きしない")

print(store.download_text("reports/2026-11.json"))

# 一覧（API のページング用: 継続トークンを返す）
page = store.list_page("reports/", page_size=100)
print([e.name for e in page.entries], "more" if page.continuation_token else "end")

# 15 分だけ読める URL（ユーザー委任 SAS）。URL 自体が鍵なのでログ・チャットに貼らない。
url = store.generate_read_url("reports/2026-11.json", timedelta(minutes=15), download_as="report.json")
print("SAS URL generated:", len(url) > 0)

store.delete("reports/2026-11.json")
service.close()
credential.close()
