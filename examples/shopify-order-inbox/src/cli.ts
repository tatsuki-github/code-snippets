import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { readShopifyOrderCreated } from './lib/shopifyOrderWebhook';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-shopify-secret';
  const raw = Buffer.from(JSON.stringify(input.order));
  const signature = createHmac('sha256', secret).update(raw).digest('base64');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE queue (shop TEXT, delivery_id TEXT, event_id TEXT, order_id TEXT, PRIMARY KEY(shop, delivery_id))');
    const insert = db.prepare('INSERT INTO queue VALUES (?, ?, ?, ?) ON CONFLICT(shop, delivery_id) DO NOTHING');
    let accepted = 0;
    let orderId = '';
    for (const deliveryId of input.deliveries) {
      const delivery = await readShopifyOrderCreated(raw, new Headers({
        'x-shopify-hmac-sha256': signature, 'x-shopify-topic': 'orders/create', 'x-shopify-shop-domain': input.shop,
        'x-shopify-webhook-id': deliveryId, 'x-shopify-event-id': input.eventId,
      }), { clientSecret: secret, shop: input.shop });
      orderId = delivery.orderId;
      accepted += Number(insert.run(delivery.shop, delivery.deliveryId, delivery.eventId, orderId).changes);
    }
    return { accepted, duplicate: input.deliveries.length - accepted, rows: db.prepare('SELECT COUNT(*) AS count FROM queue').get()?.count, orderId };
  } finally {
    db.close();
  }
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
