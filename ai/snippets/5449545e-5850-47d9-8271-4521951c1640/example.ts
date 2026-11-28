// 注文イベントを送り、別のワーカーで受信する例（マネージド ID。Data Sender / Data Receiver ロールを付与しておく）。
import { DefaultAzureCredential } from '@azure/identity';
import { PermanentMessageError, createServiceBusClient, sendInBatches, shutdownServiceBus, startProcessor } from './azureServiceBus';

type OrderPlaced = { orderId: string; tenantId: string; total: number };

const client = createServiceBusClient(process.env.SERVICEBUS_NAMESPACE!, new DefaultAzureCredential()); // my-ns.servicebus.windows.net

// 送信: messageId を業務キーにすると、キューの重複検出（requiresDuplicateDetection）で再送しても 1 回だけ届く
const sender = client.createSender('orders');
const events: OrderPlaced[] = [{ orderId: 'o-1', tenantId: 't1', total: 1200 }, { orderId: 'o-2', tenantId: 't2', total: 800 }];
await sendInBatches(sender, events.map((e) => ({ body: e, messageId: `order-placed:${e.orderId}`, subject: 'OrderPlaced' })));

// 受信: peekLock（既定）で受け、結果に応じて complete / deadLetter / abandon
const receiver = client.createReceiver('orders', { receiveMode: 'peekLock', maxAutoLockRenewalDurationInMs: 5 * 60_000 });
const processor = startProcessor<OrderPlaced>(receiver, async (order, message) => {
  if (typeof order?.orderId !== 'string') throw new PermanentMessageError('orderId がない', 'InvalidSchema');
  console.info('処理', order.orderId, '配信回数', message.deliveryCount);
  // ここで DB 更新など（同じメッセージが 2 回来ても結果が変わらないように）
}, { maxConcurrentCalls: 8 });

process.once('SIGTERM', () => {
  void shutdownServiceBus(client, [processor, sender]).finally(() => process.exit(0));
});
