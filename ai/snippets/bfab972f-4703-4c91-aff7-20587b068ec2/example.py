"""function_app.py の例: Durable Functions の Blueprint を登録する。

requirements.txt: azure-functions / azure-functions-durable
host.json: extensionBundle（Microsoft.Azure.Functions.ExtensionBundle, [4.*, 5.0.0)）。
ストレージは ID ベース: AzureWebJobsStorage__accountName=<アカウント名>（関数アプリの ID に
「ストレージ BLOB データ所有者」「ストレージ キュー データ共同作成者」「ストレージ テーブル データ共同作成者」）。

起動:   curl -X POST "http://localhost:7071/api/orchestrators/order_chain" -H "Content-Type: application/json" \
          -d '{"orderId": "o-1", "items": [{"sku": "A", "quantity": 1}]}'
        → 202 と statusQueryGetUri（状態の確認 URL。関数キーを含むので共有しない）
二重起動の防止: .../orchestrators/process_batches?instanceId=nightly-2026-11-28（実行中なら 409）
"""
import azure.durable_functions as df
import azure.functions as func

from azure_durable_orchestrations import bp

app = df.DFApp(http_auth_level=func.AuthLevel.FUNCTION)
app.register_functions(bp)

if __name__ == "__main__":
    for f in app.get_functions():
        print(f.get_function_name())
