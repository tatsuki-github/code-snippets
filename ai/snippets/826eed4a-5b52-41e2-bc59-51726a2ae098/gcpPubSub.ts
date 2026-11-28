/**
 * Cloud Pub/Sub の公開と受信（公式 SDK @google-cloud/pubsub・ADC）。鍵ファイルは使わない。
 * 認証は ADC: Cloud Run / GKE ではアタッチしたサービスアカウント（公開は roles/pubsub.publisher、受信は roles/pubsub.subscriber）、
 * ローカルでは `gcloud auth application-default login`。プロジェクト ID・トピック名・サブスクリプション名は引数か環境変数で渡す。
 * 提供: 公開（バッチ設定・JSON・属性・順序指定キーと失敗時の resumePublishing・flush）、
 * 受信（flowControl・成功で ack / 失敗で nack・致命的なエラーで停止・処理中を待ってから close）。
 * 公開の再試行は SDK 既定（gax の指数バックオフ）に任せ、ここでは二重に再試行しない。
 */
import type { Attributes, BatchPublishOptions, PublishOptions, SubscriberOptions } from '@google-cloud/pubsub';

/** SDK の Topic のうち、ここで使う部分（`pubsub.topic(name, options)` をそのまま渡せる）。 */
export interface TopicLike {
  readonly name: string;
  publishMessage(message: { data: Buffer; attributes?: Attributes; orderingKey?: string }): Promise<string>;
  resumePublishing(orderingKey: string): void;
  flush(): Promise<void>;
}

/** Pub/Sub の制限（メッセージ 10 MB・属性 100 個・キー 256 バイト・値 1024 バイト・順序指定キー 1024 バイト）。 */
export const PUBSUB_LIMITS = { maxMessageBytes: 10_000_000, maxAttributes: 100, maxAttributeKeyBytes: 256, maxAttributeValueBytes: 1024, maxOrderingKeyBytes: 1024 } as const;

/**
 * pubsub.topic(name, options) に渡す設定。順序指定キーを使うときは messageOrdering: true が要る
 * （サブスクリプション側でも enableMessageOrdering を有効にし、同じリージョンのエンドポイントに公開すると順序が保たれやすい）。
 */
export function publisherOptions(o: { batching?: BatchPublishOptions; messageOrdering?: boolean } = {}): PublishOptions {
  return {
    // 既定は 100 件 / 1 MB / 10 ms。遅延を許せるなら maxMilliseconds を上げるとまとめて送れる。
    batching: { maxMessages: 100, maxBytes: 1024 * 1024, maxMilliseconds: 10, ...o.batching },
    messageOrdering: o.messageOrdering ?? false,
  };
}

export class PubSubPublishError extends Error {
  constructor(message: string, readonly orderingKey?: string, options?: { cause?: unknown }) { super(message, options); this.name = 'PubSubPublishError'; }
}

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
function validateAttributes(attributes: Record<string, string> = {}): Attributes {
  const entries = Object.entries(attributes);
  if (entries.length > PUBSUB_LIMITS.maxAttributes) throw new RangeError(`属性は ${PUBSUB_LIMITS.maxAttributes} 個までです`);
  for (const [k, v] of entries) {
    if (typeof v !== 'string') throw new TypeError(`属性 ${k} の値は文字列にしてください`);
    if (!k || bytes(k) > PUBSUB_LIMITS.maxAttributeKeyBytes || k.startsWith('goog')) throw new RangeError(`属性キーが不正です（空・256 バイト超・goog で始まる）: ${k}`);
    if (bytes(v) > PUBSUB_LIMITS.maxAttributeValueBytes) throw new RangeError(`属性 ${k} の値が 1024 バイトを超えています`);
  }
  return attributes;
}

/** JSON を公開するラッパー。1 プロセスで 1 つ作って使い回す（バッチが効く）。 */
export class JsonPublisher {
  constructor(private readonly topic: TopicLike) {}

  /**
   * 公開してメッセージ ID を返す。orderingKey 付きで失敗すると SDK はそのキーの公開を止めるので、
   * resumePublishing で再開してから PubSubPublishError を投げる（呼び出し側で同じキーの後続を再送するか判断する）。
   */
  async publish(payload: unknown, o: { orderingKey?: string; attributes?: Record<string, string> } = {}): Promise<string> {
    const data = Buffer.from(JSON.stringify(payload) ?? 'null', 'utf8');
    if (data.length > PUBSUB_LIMITS.maxMessageBytes) throw new RangeError(`メッセージが ${PUBSUB_LIMITS.maxMessageBytes} バイトを超えています（${data.length}）。本体は Cloud Storage に置き、パスを送ってください`);
    if (o.orderingKey !== undefined && (!o.orderingKey || bytes(o.orderingKey) > PUBSUB_LIMITS.maxOrderingKeyBytes)) throw new RangeError('orderingKey は 1〜1024 バイトにしてください');
    const attributes = validateAttributes({ 'content-type': 'application/json', ...o.attributes });
    try {
      return await this.topic.publishMessage({ data, attributes, ...(o.orderingKey ? { orderingKey: o.orderingKey } : {}) });
    } catch (e) {
      if (o.orderingKey) this.topic.resumePublishing(o.orderingKey);
      throw new PubSubPublishError(`${this.topic.name} への公開に失敗しました: ${(e as Error).message}`, o.orderingKey, { cause: e });
    }
  }

  /** バッファーに残っているメッセージを送り切る（終了前に呼ぶ）。 */
  flush(): Promise<void> { return this.topic.flush(); }
}

/** 受信したメッセージ（SDK の Message のうち、ここで使う部分）。 */
export interface ReceivedMessage {
  readonly id: string;
  readonly data: Buffer;
  readonly attributes: Record<string, string>;
  readonly orderingKey?: string;
  /** デッドレターを設定したサブスクリプションでだけ 1 以上になる（それ以外は 0）。 */
  readonly deliveryAttempt: number;
  ack(): void;
  nack(): void;
}
/** SDK の Subscription のうち、ここで使う部分（`pubsub.subscription(name, options)` をそのまま渡せる）。 */
export interface SubscriptionLike {
  readonly name: string;
  on(event: 'message', listener: (message: ReceivedMessage) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  close(): Promise<void>;
}

/**
 * pubsub.subscription(name, options) に渡す設定。maxMessages は「受け取って未 ack の件数」の上限で、
 * 並列に処理する件数の上限にもなる。allowExcessMessages: false で上限を厳密に守る。
 */
export function subscriberOptions(o: { maxMessages?: number; maxBytes?: number } = {}): SubscriberOptions {
  return { flowControl: { maxMessages: o.maxMessages ?? 10, maxBytes: o.maxBytes ?? 50 * 1024 * 1024, allowExcessMessages: false } };
}

/** ハンドラーがこれを投げたら再配信しても無駄（形が不正など）なので ack して捨てる。 */
export class PoisonMessageError extends Error { constructor(m: string, o?: { cause?: unknown }) { super(m, o); this.name = 'PoisonMessageError'; } }

/** JSON のメッセージを解析する。解析できなければ PoisonMessageError。 */
export function decodeJsonMessage<T = unknown>(message: Pick<ReceivedMessage, 'id' | 'data'>): T {
  try { return JSON.parse(message.data.toString('utf8')) as T; } catch (e) { throw new PoisonMessageError(`メッセージ ${message.id} は JSON ではありません`, { cause: e }); }
}

export interface RunningSubscriber {
  /** 新しいメッセージの受け付けをやめ、処理中のものを待ってから（最大 drainTimeoutMs）close する。 */
  stop(): Promise<void>;
  /** stop で正常に終わると resolve、致命的なエラー（権限・サブスクリプションなし等）で止まると reject。 */
  readonly done: Promise<void>;
}

export function startSubscriber(
  subscription: SubscriptionLike,
  handler: (message: ReceivedMessage) => Promise<void>,
  o: { drainTimeoutMs?: number; onHandlerError?: (error: unknown, message: ReceivedMessage) => void } = {},
): RunningSubscriber {
  const inFlight = new Set<Promise<void>>();
  let stopping: Promise<void> | undefined;
  let settle!: { resolve: () => void; reject: (e: unknown) => void };
  const done = new Promise<void>((resolve, reject) => { settle = { resolve, reject }; });
  void done.catch(() => undefined); // done を待たない呼び出し側でも未処理の reject にしない

  subscription.on('message', (message) => {
    // 停止中に届いたものはすぐ nack して、他のインスタンスへ再配信させる。
    if (stopping) { message.nack(); return; }
    const p = (async () => {
      try {
        await handler(message);
        message.ack();
      } catch (e) {
        o.onHandlerError?.(e, message);
        if (e instanceof PoisonMessageError) message.ack();
        else message.nack(); // サブスクリプションの再試行ポリシー（指数バックオフ）とデッドレターに任せる
      }
    })();
    inFlight.add(p);
    void p.finally(() => inFlight.delete(p));
  });

  const drainAndClose = async () => {
    const timeout = o.drainTimeoutMs ?? 8_000; // Cloud Run は SIGTERM から 10 秒で強制終了する
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.allSettled([...inFlight]), new Promise((r) => { timer = setTimeout(r, timeout); })]);
    clearTimeout(timer);
    await subscription.close();
  };

  subscription.on('error', (error) => {
    // 'error' はストリームが回復できない状態（PERMISSION_DENIED・NOT_FOUND など）。SDK は一時的な切断を自分で再接続する。
    if (stopping) return;
    stopping = drainAndClose().then(() => settle.reject(error), (closeErr) => settle.reject(new AggregateError([error, closeErr], `${subscription.name} の受信が停止しました`)));
  });

  return {
    done,
    stop() {
      if (!stopping) stopping = drainAndClose().then(() => settle.resolve(), (e) => settle.reject(e));
      return stopping;
    },
  };
}
