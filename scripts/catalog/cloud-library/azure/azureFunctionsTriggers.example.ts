// src/functions/triggers.ts — 依存（業務処理）を組み立てて、トリガー関数をまとめて登録する例。
// local.settings.json（ローカル。Azure ではアプリ設定）に ID ベース接続の設定を書く:
// {
//   "IsEncrypted": false,
//   "Values": {
//     "FUNCTIONS_WORKER_RUNTIME": "node",
//     "AzureWebJobsStorage": "UseDevelopmentStorage=true",          // ローカルは Azurite（Azure 上は AzureWebJobsStorage__accountName）
//     "QueueStorage__queueServiceUri": "https://myacct.queue.core.windows.net",
//     "BlobStorage__blobServiceUri": "https://myacct.blob.core.windows.net",
//     "BlobStorage__queueServiceUri": "https://myacct.queue.core.windows.net",
//     "ServiceBusConnection__fullyQualifiedNamespace": "my-ns.servicebus.windows.net",
//     "CosmosDB__accountEndpoint": "https://my-cosmos.documents.azure.com:443/"
//   }
// }
// ローカルでは az login した自分のアカウントで各リソースにつながる（同じロールを自分にも付与しておく）。
import { registerTriggerFunctions } from './azureFunctionsTriggers';

registerTriggerFunctions({
  runNightlyCleanup: async (now) => {
    console.log('期限切れデータを削除', now.toISOString());
    return 0;
  },
  processWorkItem: async (item) => {
    // 同じ item.id が 2 回来ても結果が変わらないように（例: 処理済みフラグを条件付き書き込みで立てる）
    console.log('work item', item.id, item.kind);
  },
  processUploadedBlob: async (name, data) => {
    console.log('アップロード', name, data.length, 'バイト');
  },
  handleOrderEvent: async ({ orderId }, messageId) => {
    console.log('注文イベント', orderId, messageId);
  },
  projectOrderChanges: async (docs) => {
    // 例: 検索用の集計コンテナーや Azure AI Search へ反映
    console.log('変更', docs.map((d) => `${d.id}:${d.status}`).join(', '));
  },
});

// host.json の例:
// { "version": "2.0",
//   "extensionBundle": { "id": "Microsoft.Azure.Functions.ExtensionBundle", "version": "[4.*, 5.0.0)" },
//   "extensions": { "queues": { "maxDequeueCount": 5, "visibilityTimeout": "00:00:30" },
//                   "serviceBus": { "maxConcurrentCalls": 16, "autoCompleteMessages": true } } }
