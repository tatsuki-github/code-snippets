// 使用例: テーブル orders（PK: tenantId / SK: orderId）。IAM ロールに dynamodb:GetItem / PutItem / UpdateItem / Query / BatchWriteItem 等を付ける。
import { DynamoConflictError, DynamoRepository, createDocumentClient } from './awsDynamoRepository';

type Order = { tenantId: string; orderId: string; status: string; total: number; version?: number };

const doc = createDocumentClient();
const orders = new DynamoRepository<Order>(doc, process.env.TABLE_NAME ?? 'orders', { partitionKey: 'tenantId', sortKey: 'orderId' });

await orders.create({ tenantId: 't1', orderId: '2026-11-28#0001', status: 'new', total: 1200 });

// 取り直し → 更新を、競合したら数回やり直す
for (let attempt = 0; attempt < 3; attempt++) {
  const cur = await orders.get({ tenantId: 't1', orderId: '2026-11-28#0001' }, { consistent: true });
  if (!cur) break;
  try {
    await orders.update({ tenantId: 't1', orderId: cur.orderId }, { status: 'paid' }, cur.version ?? 0);
    break;
  } catch (e) {
    if (!(e instanceof DynamoConflictError)) throw e;
  }
}

// API の ?cursor= にそのまま使えるトークンでページング
let cursor: string | undefined;
do {
  const page = await orders.queryPage('t1', { limit: 50, sortKeyBeginsWith: '2026-11', newestFirst: true, nextToken: cursor });
  console.log(page.items.length);
  cursor = page.nextToken;
} while (cursor);

// 在庫を減らしつつ注文を作る（全部成功か全部失敗）
await orders.transactWrite([
  { Put: { TableName: 'orders', Item: { tenantId: 't1', orderId: '2026-11-28#0002', status: 'new', total: 500, version: 1 }, ConditionExpression: 'attribute_not_exists(tenantId)' } },
  { Update: { TableName: 'stock', Key: { sku: 'A-1' }, UpdateExpression: 'SET qty = qty - :n', ConditionExpression: 'qty >= :n', ExpressionAttributeValues: { ':n': 1 } } },
], 'order-2026-11-28-0002');

doc.destroy();
