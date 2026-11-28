import { PubSub } from '@google-cloud/pubsub';
import { decodeJsonMessage, JsonPublisher, PoisonMessageError, publisherOptions, startSubscriber, subscriberOptions } from './gcpPubSub';

// ADC で認証する。順序指定キーを使うならリージョンのエンドポイント（例: asia-northeast1-pubsub.googleapis.com）に揃えるとよい。
const pubsub = new PubSub({ projectId: process.env.GOOGLE_CLOUD_PROJECT });

// --- 公開 ---
const topic = pubsub.topic(process.env.PUBSUB_TOPIC ?? 'orders', publisherOptions({ messageOrdering: true, batching: { maxMilliseconds: 50 } }));
const publisher = new JsonPublisher(topic);
const id = await publisher.publish({ orderId: 'o-1001', status: 'paid' }, { orderingKey: 'customer-c-1', attributes: { eventType: 'order.paid' } });
console.log('公開しました', id);
await publisher.flush();

// --- 受信（Cloud Run のワーカーなど常駐プロセス） ---
type OrderEvent = { orderId: string; status: string };
const subscription = pubsub.subscription(process.env.PUBSUB_SUBSCRIPTION ?? 'orders-worker', subscriberOptions({ maxMessages: 20 }));
const running = startSubscriber(subscription, async (message) => {
  const event = decodeJsonMessage<OrderEvent>(message);
  if (typeof event.orderId !== 'string') throw new PoisonMessageError(`メッセージ ${message.id} に orderId がありません`);
  // 少なくとも 1 回配信なので、同じ message.id / orderId を二度処理しても安全にしておく（Firestore の create で記録する等）。
  console.log('処理', event.orderId, message.deliveryAttempt);
}, { onHandlerError: (e, m) => console.error('処理に失敗', m.id, (e as Error).message) });

process.once('SIGTERM', () => { void running.stop().then(() => pubsub.close()); });
running.done.catch((e: unknown) => { console.error('受信が停止しました', (e as Error).message); process.exitCode = 1; });
