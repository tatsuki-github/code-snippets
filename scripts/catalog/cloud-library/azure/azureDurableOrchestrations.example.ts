// src/functions/durable.ts — アクティビティ（I/O をする部分）を実装して登録する例。
// host.json: { "version": "2.0", "extensionBundle": { "id": "Microsoft.Azure.Functions.ExtensionBundle", "version": "[4.*, 5.0.0)" },
//              "extensions": { "durableTask": { "hubName": "OrdersHub" } } }
// タスク ハブのストレージは AzureWebJobsStorage（ID ベースなら AzureWebJobsStorage__accountName + MI に Storage Blob/Queue/Table Data Contributor）。
import { registerDurableFunctions } from './azureDurableOrchestrations';

registerDurableFunctions({
  validateOrder: async (input) => {
    const o = input as { orderId: string; amount: number };
    if (o.amount > 1_000_000) throw new Error('金額が上限を超えています'); // 再試行しない（チェーン側で再試行なしで呼んでいる）
    return true;
  },
  // 冪等にする: 同じ orderId で 2 回呼ばれても在庫を 2 回引き当てない（引当 ID を orderId から決める等）
  reserveStock: async (input) => `rsv-${(input as { orderId: string }).orderId}`,
  chargePayment: async (input) => `pay-${(input as { orderId: string }).orderId}`, // 決済 API の冪等キーに orderId を渡す
  sendReceipt: async () => null,
  listItems: async (batchId) => Array.from({ length: 50 }, (_, i) => `${String(batchId)}-${i}`),
  processItem: async (id) => {
    try {
      // …1 件の処理…
      return { id, ok: true };
    } catch {
      return { id, ok: false }; // 1 件の失敗で全体を止めない
    }
  },
  summarize: async (input) => ({ count: (input as { results: unknown[] }).results.length }),
});

// 起動: curl -X POST "https://<app>.azurewebsites.net/api/orders/o-1001/process?code=<関数キー>" -H 'content-type: application/json' -d '{"amount":1200}'
// → 202 と statusQueryGetUri。GET すると runtimeStatus / customStatus / output が見える。
