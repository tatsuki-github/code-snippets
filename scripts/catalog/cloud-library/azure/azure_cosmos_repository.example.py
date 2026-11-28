"""Cosmos DB をマネージド ID / az login で使う例（キー・接続文字列なし）。

前提: アカウントのデータプレーン RBAC で、実行する ID に「Cosmos DB 組み込みデータ共同作成者」を割り当てる
（az cosmosdb sql role assignment create … --role-definition-id 00000000-0000-0000-0000-000000000002）。
環境変数: COSMOS_ENDPOINT=https://<account>.documents.azure.com:443/、COSMOS_DATABASE、COSMOS_CONTAINER（パーティションキー /pk）。
"""
import os

from azure.identity import DefaultAzureCredential

from azure_cosmos_repository import CosmosRepository, ItemAlreadyExistsError, create_cosmos_client

credential = DefaultAzureCredential()  # Azure 上ではマネージド ID が使われる
client = create_cosmos_client(os.environ["COSMOS_ENDPOINT"], credential)  # プロセスで 1 つ
container = client.get_database_client(os.environ["COSMOS_DATABASE"]).get_container_client(os.environ["COSMOS_CONTAINER"])
repo = CosmosRepository(container)

try:
    repo.create({"id": "order-1", "pk": "tenant-a", "status": "open", "count": 0})
except ItemAlreadyExistsError:
    pass

# 読み直しつきの更新（412 のときは自動で読み直す）
repo.update("order-1", "tenant-a", lambda d: {**d, "count": d["count"] + 1})

# 部分更新（status が open のときだけ）
repo.patch(
    "order-1",
    "tenant-a",
    [{"op": "set", "path": "/status", "value": "closed"}],
    filter_predicate="from c where c.status = 'open'",
)

# API のページング: 継続トークンをクライアントへ返し、次のリクエストでそのまま受け取る
page = repo.query_page("SELECT * FROM c WHERE c.pk = @pk", {"pk": "tenant-a"}, page_size=50, partition_key="tenant-a")
print(len(page.items), "items; next token:", "yes" if page.continuation_token else "none")

repo.delete("order-1", "tenant-a")  # 2 回目以降は False
client.close()
credential.close()
