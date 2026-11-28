// App Service / Functions（マネージド ID）から Cosmos DB を使う例。キーは使わない。
// 事前に: az cosmosdb sql role assignment create --account-name <acct> -g <rg> \
//   --role-definition-id 00000000-0000-0000-0000-000000000002 --principal-id <MI の objectId> --scope "/"
import { DefaultAzureCredential } from '@azure/identity';
import { CosmosPreconditionFailedError, CosmosRepository, createCosmosClient } from './azureCosmosRepository';

type Order = { id: string; tenantId: string; status: 'open' | 'paid' | 'cancelled'; total: number; items: { sku: string; qty: number }[] };

const credential = new DefaultAzureCredential(); // 本番は azureCredential.ts の getAzureCredential() を推奨
const client = createCosmosClient(process.env.COSMOS_ENDPOINT!, credential); // https://<acct>.documents.azure.com:443/
const orders = new CosmosRepository<Order>(client.database('shop').container('orders'), (o) => o.tenantId);

// 作成（同じ id は CosmosConflictError）
await orders.create({ id: 'o-1001', tenantId: 't1', status: 'open', total: 1200, items: [{ sku: 'A', qty: 2 }] });

// 楽観ロックつきの更新（他者と同時に更新しても取りこぼさない）
await orders.update('o-1001', 't1', (o) => ({ ...o, items: [...o.items, { sku: 'B', qty: 1 }], total: o.total + 800 }));

// 条件つき部分更新（open のときだけ paid にする）
try {
  await orders.patch('o-1001', 't1', [{ op: 'set', path: '/status', value: 'paid' }], { condition: "FROM c WHERE c.status = 'open'" });
} catch (e) {
  if (e instanceof CosmosPreconditionFailedError) console.warn('すでに open ではありません');
  else throw e;
}

// API のページング: 継続トークンをそのまま次のリクエストに渡す
const page = await orders.queryPage('SELECT * FROM c WHERE c.status = @s ORDER BY c._ts DESC', { '@s': 'paid' }, { partitionKey: 't1', maxItemCount: 50 });
console.log(page.items.length, 'next:', page.continuationToken, 'RU:', page.requestCharge);

client.dispose(); // プロセス終了時（常駐アプリでは作り直さず使い回す）
