/**
 * Azure Service Bus を公式 SDK（@azure/service-bus）+ マネージド ID で使う（接続文字列・SAS キーなし）。
 * - 送信: createMessageBatch + tryAddMessage で上限（サイズ）ごとに分割して送る。messageId を必ず付けて重複検出に使う。
 *         sessionId ごとに分けてバッチにする（セッション有効なキュー / パーティション分割されたエンティティでは 1 バッチ = 1 セッション）。
 * - 受信: subscribe（autoCompleteMessages: false）。成功 → complete、恒久的な失敗 → deadLetter、一時的な失敗 → abandon（再配信される）。
 *         再配信は maxDeliveryCount（既定 10）を超えるとサービス側で配信不能キューへ移る。ハンドラーは冪等にする。
 * - 終了: subscribe の close → receiver / sender の close → client の close（SIGTERM で順に閉じる）。
 * 必要なロール: Azure Service Bus Data Sender / Data Receiver。
 */
import { randomUUID } from 'node:crypto';
import {
  ServiceBusClient,
  type ServiceBusMessage,
  type ServiceBusMessageBatch,
  type ServiceBusReceivedMessage,
  type ServiceBusReceiver,
  type ServiceBusSender,
  type ProcessErrorArgs,
} from '@azure/service-bus';
import type { TokenCredential } from '@azure/identity';

/** 名前空間（<ns>.servicebus.windows.net）と資格情報でクライアントを作る。アプリで 1 つを共有する（AMQP 接続を共有するため）。 */
export function createServiceBusClient(fullyQualifiedNamespace: string, credential: TokenCredential): ServiceBusClient {
  if (!/^[a-z][a-z0-9-]{4,48}[a-z0-9]\.servicebus\.(windows\.net|chinacloudapi\.cn|usgovcloudapi\.net)$/i.test(fullyQualifiedNamespace)) {
    throw new Error(`完全修飾名前空間の形式が不正です（例: my-ns.servicebus.windows.net）: ${fullyQualifiedNamespace}`);
  }
  // 一時的な失敗の再試行は SDK の retryOptions（既定 3 回・指数バックオフ）に任せる
  return new ServiceBusClient(fullyQualifiedNamespace, credential);
}

/** 恒久的な失敗（入力が不正など、何度やっても成功しない）を表す。これを投げると配信不能キューへ送る。 */
export class PermanentMessageError extends Error {
  constructor(message: string, readonly reason = 'PermanentFailure') { super(message); this.name = 'PermanentMessageError'; }
}

export interface OutgoingMessage<T> {
  body: T;
  /** 重複検出のキー（同じ業務イベントには同じ ID を付ける）。省略時は UUID（＝再送しても重複検出されない）。 */
  messageId?: string;
  sessionId?: string;
  subject?: string;
  applicationProperties?: Record<string, string | number | boolean | Date>;
  /** 予約配信（この時刻まで受信者に見えない）。 */
  scheduledEnqueueTimeUtc?: Date;
}

export type SenderLike = Pick<ServiceBusSender, 'createMessageBatch' | 'sendMessages'>;

/**
 * メッセージを上限ごとのバッチに分けて送る。1 件でバッチに入らないもの（既定 256 KB / Premium は設定次第）は例外。
 * 途中で失敗すると前半のバッチは送信済みになる。再送しても重複しないよう、messageId を業務キーから決めて重複検出を有効にしておく。
 */
export async function sendInBatches<T>(sender: SenderLike, messages: OutgoingMessage<T>[], o: { maxSizeInBytes?: number } = {}): Promise<{ sent: number; batches: number }> {
  const groups = new Map<string | undefined, ServiceBusMessage[]>();
  for (const m of messages) {
    const msg: ServiceBusMessage = {
      body: m.body,
      contentType: 'application/json',
      messageId: m.messageId ?? randomUUID(),
      sessionId: m.sessionId,
      subject: m.subject,
      applicationProperties: m.applicationProperties,
      scheduledEnqueueTimeUtc: m.scheduledEnqueueTimeUtc,
    };
    const list = groups.get(m.sessionId) ?? [];
    list.push(msg);
    groups.set(m.sessionId, list);
  }
  let sent = 0, batches = 0;
  const flush = async (batch: ServiceBusMessageBatch) => {
    if (batch.count === 0) return;
    await sender.sendMessages(batch);
    sent += batch.count;
    batches++;
  };
  for (const list of groups.values()) {
    let batch = await sender.createMessageBatch({ maxSizeInBytes: o.maxSizeInBytes });
    for (const msg of list) {
      if (batch.tryAddMessage(msg)) continue;
      if (batch.count === 0) throw new RangeError(`メッセージが大きすぎてバッチに入りません（上限 ${batch.maxSizeInBytes} バイト）: messageId=${String(msg.messageId)}`);
      await flush(batch);
      batch = await sender.createMessageBatch({ maxSizeInBytes: o.maxSizeInBytes });
      if (!batch.tryAddMessage(msg)) throw new RangeError(`メッセージが大きすぎてバッチに入りません（上限 ${batch.maxSizeInBytes} バイト）: messageId=${String(msg.messageId)}`);
    }
    await flush(batch);
  }
  return { sent, batches };
}

export type ReceiverLike = Pick<ServiceBusReceiver, 'subscribe' | 'completeMessage' | 'abandonMessage' | 'deadLetterMessage' | 'close'>;

export interface ProcessorOptions {
  /** 同時に処理するメッセージ数（既定 1）。順序が大事なら 1 かセッションを使う。 */
  maxConcurrentCalls?: number;
  /** 例外を恒久的な失敗とみなすか（既定: PermanentMessageError と SyntaxError（JSON の不正）だけ）。 */
  isPermanent?: (error: unknown) => boolean;
  /** 受信・ロック更新などの SDK 側のエラー。既定は console.error（SDK は自動で再接続する）。 */
  onError?: (args: ProcessErrorArgs) => void | Promise<void>;
  log?: Pick<Console, 'info' | 'warn' | 'error'>;
}

/**
 * キュー / サブスクリプションの受信を始める。handler が正常に終われば complete、例外なら種類に応じて deadLetter / abandon。
 * 返り値の close() で受信を止めてから receiver を閉じる（処理中のメッセージは終わるまで待つ）。
 */
export function startProcessor<T>(
  receiver: ReceiverLike,
  handler: (body: T, message: ServiceBusReceivedMessage) => Promise<void>,
  o: ProcessorOptions = {},
): { close: () => Promise<void> } {
  const log = o.log ?? console;
  const isPermanent = o.isPermanent ?? ((e) => e instanceof PermanentMessageError || e instanceof SyntaxError);
  const subscription = receiver.subscribe(
    {
      processMessage: async (message) => {
        try {
          await handler(message.body as T, message);
        } catch (e) {
          const err = e instanceof Error ? e : new Error(String(e));
          if (isPermanent(e)) {
            log.warn(`配信不能キューへ移します: messageId=${String(message.messageId)} ${err.message}`);
            await receiver.deadLetterMessage(message, {
              deadLetterReason: e instanceof PermanentMessageError ? e.reason : err.name,
              deadLetterErrorDescription: err.message.slice(0, 1024),
            });
          } else {
            log.warn(`一時的な失敗のため再配信します（${message.deliveryCount ?? 0} 回目）: messageId=${String(message.messageId)} ${err.message}`);
            await receiver.abandonMessage(message);
          }
          return;
        }
        // ロックが切れていると complete は MessageLockLost で失敗し、メッセージは再配信される（だから冪等に）
        await receiver.completeMessage(message);
      },
      processError: async (args) => {
        if (o.onError) return o.onError(args);
        log.error(`Service Bus のエラー（${args.errorSource}・${args.entityPath}）: ${args.error.message}`);
      },
    },
    { autoCompleteMessages: false, maxConcurrentCalls: o.maxConcurrentCalls ?? 1 },
  );
  let closing: Promise<void> | undefined;
  return {
    close: () => (closing ??= (async () => { await subscription.close(); await receiver.close(); })()),
  };
}

/**
 * 正常終了: 受信を止め → 送信側を閉じ → クライアントを閉じる。timeoutMs（既定 10 秒）を超えたら諦めて戻る。
 * 例: process.once('SIGTERM', () => shutdownServiceBus(client, [processor, sender]).finally(() => process.exit(0)))
 */
export async function shutdownServiceBus(client: Pick<ServiceBusClient, 'close'>, closables: { close: () => Promise<void> }[], timeoutMs = 10_000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((r) => { timer = setTimeout(() => r(false), timeoutMs); });
  const work = (async () => {
    await Promise.allSettled(closables.map((c) => c.close()));
    await client.close();
    return true as const;
  })();
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
