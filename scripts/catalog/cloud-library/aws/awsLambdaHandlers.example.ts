// 使用例: 1 つのファイルから 4 種類のハンドラーを export し、それぞれ別の Lambda 関数（handler: index.createItem 等）に割り当てる。
import { HttpError, httpHandler, parseJsonBody, s3Handler, scheduledHandler, sqsHandler } from './awsLambdaHandlers';

type NewItem = { name: string; price: number };
const validateNewItem = (v: unknown): NewItem => {
  const o = v as Partial<NewItem>;
  if (typeof o?.name !== 'string' || typeof o.price !== 'number' || o.price < 0) throw new Error('name（文字列）と price（0 以上の数）が必要です');
  return { name: o.name, price: o.price };
};

// POST /tenants/{tenantId}/items（HTTP API・ペイロード v2）
export const createItem = httpHandler(async (event) => {
  const tenantId = event.pathParameters?.tenantId;
  if (!tenantId) throw new HttpError(400, 'missing_tenant', 'tenantId が必要です');
  const item = parseJsonBody(event, validateNewItem);
  // await repo.create({ tenantId, ...item }) など
  return { status: 201, body: { tenantId, ...item } };
});

// s3:ObjectCreated:* の通知（日本語や空白を含むキーもデコード済みで届く）
export const onUpload = s3Handler(async ({ bucket, key, size }) => {
  console.log(`s3://${bucket}/${key} (${size} バイト) を処理`);
});

// EventBridge Scheduler / ルールの cron(0 15 * * ? *)（日本時間 0 時）
export const nightly = scheduledHandler(async ({ scheduledAt, remainingMs }) => {
  const day = scheduledAt.toISOString().slice(0, 10); // 冪等キー（同じ予定時刻の再実行で二重に集計しない）
  while (remainingMs() > 10_000) { /* 残り 10 秒を切るまで少しずつ処理する */ break; }
  console.log('日次集計', day);
});

// SQS（イベントソースマッピングで FunctionResponseTypes: ['ReportBatchItemFailures'] を設定）
export const onJob = sqsHandler<{ type: string; id: string }>(async (job, record) => {
  console.log('ジョブ', job.type, job.id, record.messageId);
});
