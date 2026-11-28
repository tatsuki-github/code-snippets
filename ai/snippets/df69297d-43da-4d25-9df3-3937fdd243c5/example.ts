import { MemoryInboxStore, businessKey, consumeOnce } from './idempotentConsumer';

const inbox = new MemoryInboxStore(); // 本番は DB の一意制約や Redis で InboxStore を実装する

// SQS / Kafka のコンシューマ: 同じ注文イベントが 2 回届いても在庫引当は 1 回だけ
async function onMessage(msg: { orderId: string; eventSeq: number }) {
  const r = await consumeOnce(inbox, businessKey({ orderId: msg.orderId, seq: msg.eventSeq }), async () => {
    console.log('在庫を引き当てる', msg.orderId);
    return 'ok';
  });
  return r.status; // 'processed' | 'duplicate'（どちらも ack してよい）
}
console.log(await onMessage({ orderId: 'A-1', eventSeq: 1 }), await onMessage({ orderId: 'A-1', eventSeq: 1 }));
