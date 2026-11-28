"""function_app.py の例: トリガーの Blueprint を登録する。ID ベース接続のアプリ設定は下のとおり。

local.settings.json（ローカル。az login の資格情報で接続される。値に秘密は入らない）:
{
  "IsEncrypted": false,
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "python",
    "AzureWebJobsStorage__accountName": "<host-storage>",
    "WorkQueue__queueServiceUri": "https://<account>.queue.core.windows.net",
    "UploadStorage__blobServiceUri": "https://<account>.blob.core.windows.net",
    "UploadStorage__queueServiceUri": "https://<account>.queue.core.windows.net",
    "ServiceBusConnection__fullyQualifiedNamespace": "<namespace>.servicebus.windows.net",
    "CosmosDbConnection__accountEndpoint": "https://<account>.documents.azure.com:443/"
  }
}
Azure 上ではアプリ設定に同じ名前で入れる。ユーザー割り当て ID なら
  WorkQueue__credential=managedidentity / WorkQueue__clientId=<クライアント ID>（接頭辞ごとに）。

host.json（キューの再試行回数。-poison へ移るまでの回数をコードの MAX_DEQUEUE_COUNT と合わせる）:
{ "version": "2.0",
  "extensionBundle": { "id": "Microsoft.Azure.Functions.ExtensionBundle", "version": "[4.*, 5.0.0)" },
  "extensions": { "queues": { "maxDequeueCount": 5, "visibilityTimeout": "00:00:30" } } }
"""
import azure.functions as func

from azure_function_triggers import bp as triggers_bp

app = func.FunctionApp()
app.register_functions(triggers_bp)

if __name__ == "__main__":
    for f in app.get_functions():
        print(f.get_function_name(), f.get_function_json())
