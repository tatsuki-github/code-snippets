/**
 * Amazon SQS の送受信（AWS SDK for JavaScript v3・公式 SDK 版）。資格情報は既定のチェーン（IAM ロール）。
 * 送信: SendMessageBatch を 10 件・合計サイズの上限で分割し、Failed のうちサーバー側の失敗だけ再送する。FIFO は MessageGroupId 必須。
 * 受信: ロングポーリング（WaitTimeSeconds 20）のループ。処理中は ChangeMessageVisibility で可視性タイムアウトを延ばし、
 * 成功分を DeleteMessageBatch で消す。失敗分は消さず、可視性タイムアウト後に再配信させる（DLQ は redrive ポリシーで）。AbortSignal で停止。
 * 少なくとも 1 回の配信なので、ハンドラーは冪等にする（MessageId や業務キーで重複を弾く）。
 */
import {
  ChangeMessageVisibilityCommand, DeleteMessageBatchCommand, ReceiveMessageCommand, SQSClient, SendMessageBatchCommand,
  type Message, type MessageAttributeValue, type SendMessageBatchRequestEntry,
} from '@aws-sdk/client-sqs';

export function createSqsClient(region = process.env.AWS_REGION): SQSClient {
  if (!region) throw new Error('リージョンを引数か環境変数 AWS_REGION で指定してください');
  return new SQSClient({ region });
}

export interface OutgoingMessage {
  body: string;
  /** FIFO キューでは必須（同じグループ内で順序が保たれる）。 */
  groupId?: string;
  /** FIFO の重複排除 ID（5 分間）。キューで ContentBasedDeduplication を有効にしていなければ必須。 */
  deduplicationId?: string;
  /** 標準キューのみ（FIFO はキュー単位の遅延のみ）。 */
  delaySeconds?: number;
  attributes?: Record<string, string>;
}
export interface SendResult { sent: number; failed: { message: OutgoingMessage; code?: string; reason?: string }[] }

/** SendMessageBatch の上限。サイズはキューの MaximumMessageSize に合わせて maxBatchBytes で広げられる。 */
export const SQS_BATCH_MAX_ENTRIES = 10;
export const SQS_DEFAULT_MAX_BATCH_BYTES = 256 * 1024;

const isFifo = (queueUrl: string) => queueUrl.endsWith('.fifo');
const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
/** SQS が数えるサイズ（本文＋属性の名前・型・値）。 */
export const sqsMessageSize = (m: OutgoingMessage) =>
  bytes(m.body) + Object.entries(m.attributes ?? {}).reduce((n, [k, v]) => n + bytes(k) + bytes('String') + bytes(v), 0);

/** 10 件かつ合計 maxBytes 以下に分ける。1 件で上限を超えるものはエラー（S3 に置いてキーだけ送る等を検討）。 */
export function chunkSqsBatch(messages: OutgoingMessage[], maxBytes = SQS_DEFAULT_MAX_BATCH_BYTES): OutgoingMessage[][] {
  const out: OutgoingMessage[][] = [];
  let cur: OutgoingMessage[] = [], size = 0;
  for (const m of messages) {
    const s = sqsMessageSize(m);
    if (s > maxBytes) throw new RangeError(`メッセージが ${maxBytes} バイトを超えています（${s} バイト）`);
    if (cur.length === SQS_BATCH_MAX_ENTRIES || size + s > maxBytes) { out.push(cur); cur = []; size = 0; }
    cur.push(m); size += s;
  }
  if (cur.length) out.push(cur);
  return out;
}

function toEntry(m: OutgoingMessage, id: string, fifo: boolean): SendMessageBatchRequestEntry {
  if (fifo && !m.groupId) throw new TypeError('FIFO キューには groupId（MessageGroupId）が必要です');
  const attrs: Record<string, MessageAttributeValue> = {};
  for (const [k, v] of Object.entries(m.attributes ?? {})) attrs[k] = { DataType: 'String', StringValue: v };
  return {
    Id: id, MessageBody: m.body, MessageAttributes: m.attributes ? attrs : undefined,
    ...(fifo ? { MessageGroupId: m.groupId, MessageDeduplicationId: m.deduplicationId } : { DelaySeconds: m.delaySeconds }),
  };
}

/** まとめて送る。SenderFault（入力の誤り）は再送せず failed に、サーバー側の失敗は maxAttempts 回まで再送する。 */
export async function sendMessages(client: SQSClient, queueUrl: string, messages: OutgoingMessage[], o: { maxAttempts?: number; maxBatchBytes?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<SendResult> {
  const fifo = isFifo(queueUrl), max = o.maxAttempts ?? 3;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const result: SendResult = { sent: 0, failed: [] };
  for (const chunk of chunkSqsBatch(messages, o.maxBatchBytes)) {
    let pending = chunk.map((m, i) => ({ id: String(i), m }));
    for (let attempt = 1; pending.length > 0; attempt++) {
      if (attempt > 1) await sleep(Math.min(100 * 2 ** attempt, 3_000));
      const res = await client.send(new SendMessageBatchCommand({ QueueUrl: queueUrl, Entries: pending.map((p) => toEntry(p.m, p.id, fifo)) }));
      result.sent += res.Successful?.length ?? 0;
      const retry: typeof pending = [];
      for (const f of res.Failed ?? []) {
        const p = pending.find((x) => x.id === f.Id);
        if (!p) continue;
        if (!f.SenderFault && attempt < max) retry.push(p);
        else result.failed.push({ message: p.m, code: f.Code, reason: f.Message });
      }
      pending = retry;
    }
  }
  return result;
}

export interface ConsumerOptions {
  signal: AbortSignal;
  /** 1 回の受信件数（1〜10）。 */
  maxMessages?: number;
  /** ロングポーリングの待ち秒数（最大 20）。空受信の課金とループの空回りを減らす。 */
  waitTimeSeconds?: number;
  /** 受信時に設定し、処理中に延ばす可視性タイムアウト（秒）。 */
  visibilityTimeout?: number;
  /** 延長の間隔（既定は visibilityTimeout の半分）。 */
  heartbeatIntervalMs?: number;
  onError?: (err: unknown, message?: Message) => void;
}

/**
 * signal が abort されるまで受信・処理・削除を繰り返す。abort すると受信中のロングポーリングも中断し、処理中の分を終えてから戻る。
 * 標準キューは 1 回の受信分を並行処理、FIFO はグループの順序を守るため順に処理し、失敗したグループの後続は飛ばす（消さない）。
 */
export async function runConsumer(client: SQSClient, queueUrl: string, handler: (message: Message) => Promise<void>, o: ConsumerOptions): Promise<void> {
  const vt = o.visibilityTimeout ?? 30, fifo = isFifo(queueUrl);
  const onError = o.onError ?? ((e: unknown) => console.error('SQS の処理に失敗しました', e instanceof Error ? e.message : e));
  while (!o.signal.aborted) {
    let messages: Message[];
    try {
      const res = await client.send(new ReceiveMessageCommand({
        QueueUrl: queueUrl, MaxNumberOfMessages: o.maxMessages ?? 10, WaitTimeSeconds: o.waitTimeSeconds ?? 20,
        VisibilityTimeout: vt, MessageSystemAttributeNames: ['ApproximateReceiveCount', 'MessageGroupId'], MessageAttributeNames: ['All'],
      }), { abortSignal: o.signal });
      messages = res.Messages ?? [];
    } catch (e) {
      if (o.signal.aborted) break;
      onError(e);
      await new Promise((r) => setTimeout(r, 1_000)); // SDK の再試行を使い切った後の失敗。少し待って続ける
      continue;
    }
    const done: Message[] = [];
    const work = async (m: Message) => {
      // 処理が長引いても他のコンシューマーへ再配信されないよう、可視性タイムアウトを延ばし続ける
      const timer = setInterval(() => {
        client.send(new ChangeMessageVisibilityCommand({ QueueUrl: queueUrl, ReceiptHandle: m.ReceiptHandle, VisibilityTimeout: vt })).catch((e: unknown) => onError(e, m));
      }, o.heartbeatIntervalMs ?? (vt * 1000) / 2);
      try { await handler(m); done.push(m); return true; } catch (e) { onError(e, m); return false; } finally { clearInterval(timer); }
    };
    if (fifo) {
      const failedGroups = new Set<string>();
      for (const m of messages) {
        const g = m.Attributes?.MessageGroupId ?? '';
        if (failedGroups.has(g)) continue;
        if (!(await work(m))) failedGroups.add(g);
      }
    } else {
      await Promise.all(messages.map(work));
    }
    if (done.length) {
      const res = await client.send(new DeleteMessageBatchCommand({ QueueUrl: queueUrl, Entries: done.map((m, i) => ({ Id: String(i), ReceiptHandle: m.ReceiptHandle })) }));
      // 削除に失敗した分は再配信される（冪等なハンドラーなら害はない）
      for (const f of res.Failed ?? []) onError(new Error(`DeleteMessageBatch に失敗: ${f.Code}`), done[Number(f.Id)]);
    }
  }
}
