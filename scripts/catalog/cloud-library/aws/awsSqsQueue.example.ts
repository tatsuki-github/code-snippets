// 使用例: ECS タスクなど常駐プロセスでの送信と受信ループ。IAM ロールに sqs:SendMessage / ReceiveMessage / DeleteMessage / ChangeMessageVisibility を付ける。
import { createSqsClient, runConsumer, sendMessages } from './awsSqsQueue';

const sqs = createSqsClient();
const queueUrl = process.env.QUEUE_URL ?? 'https://sqs.ap-northeast-1.amazonaws.com/123456789012/jobs.fifo';

const { sent, failed } = await sendMessages(sqs, queueUrl, [
  { body: JSON.stringify({ type: 'invoice.created', id: 'inv-1' }), groupId: 'tenant-1', deduplicationId: 'invoice.created:inv-1' },
  { body: JSON.stringify({ type: 'invoice.paid', id: 'inv-1' }), groupId: 'tenant-1', deduplicationId: 'invoice.paid:inv-1' },
]);
console.log(`送信 ${sent} 件`, failed.length ? `失敗 ${failed.length} 件` : '');

// SIGTERM（ECS の停止・デプロイ）で受信をやめ、処理中の分を終えてから抜ける
const ac = new AbortController();
process.once('SIGTERM', () => ac.abort());

await runConsumer(sqs, queueUrl, async (message) => {
  const job = JSON.parse(message.Body ?? '{}') as { type: string; id: string };
  console.log('処理', job.type, job.id, '受信回数', message.Attributes?.ApproximateReceiveCount);
  // ここで業務処理（冪等に）。投げると削除されず、可視性タイムアウト後に再配信される
}, { signal: ac.signal, visibilityTimeout: 60 });

sqs.destroy();
