/**
 * Azure Functions（Node.js・v4 モデル）の HTTP 以外のトリガーと出力バインド。接続はすべて ID ベース（マネージド ID）。
 * - タイマー（isPastDue の扱い・再試行ポリシー）
 * - ストレージ キュー（dequeueCount と有害メッセージ。不正な入力は例外にせず隔離キューへ出力バインドで送る）
 * - Blob（source: 'EventGrid'。ポーリングより速く確実。Event Grid のサブスクリプションが必要）
 * - Service Bus キュー（deliveryCount。例外 → 再配信 → maxDeliveryCount 超で配信不能キュー）
 * - Cosmos DB 変更フィード（リース コンテナー、ID ベース接続）
 *
 * ID ベース接続のアプリ設定（connection に書く名前 = 接頭辞。値は「キーではなく場所」だけ）:
 *   AzureWebJobsStorage__accountName      = <ストレージ アカウント名>     … ホスト用（タイマーのロック・キュー トリガーの内部）
 *   QueueStorage__queueServiceUri         = https://<acct>.queue.core.windows.net
 *   BlobStorage__blobServiceUri           = https://<acct>.blob.core.windows.net
 *   BlobStorage__queueServiceUri          = https://<acct>.queue.core.windows.net  … Blob トリガーは内部でキューも使う
 *   ServiceBusConnection__fullyQualifiedNamespace = <ns>.servicebus.windows.net
 *   CosmosDB__accountEndpoint             = https://<acct>.documents.azure.com:443/
 *   （ユーザー割り当て MI を使うなら <接頭辞>__credential = managedidentity と <接頭辞>__clientId = <クライアント ID> も）
 * 必要なロール（関数アプリの MI）: Storage Queue Data Contributor / Storage Blob Data Owner（ホスト）/ Azure Service Bus Data Receiver /
 *   Cosmos DB Built-in Data Contributor（データプレーン。監視対象とリース コンテナーの両方）。
 */
import { app, output, type InvocationContext, type Timer } from '@azure/functions';

export interface WorkItem { id: string; kind: 'resize' | 'notify'; payload: Record<string, unknown> }
export interface OrderChange { id: string; tenantId: string; status: string; _ts?: number }

/** 依存（業務処理）。テストでは偽物を渡す。 */
export interface TriggerDeps {
  runNightlyCleanup(now: Date): Promise<number>;
  processWorkItem(item: WorkItem): Promise<void>;
  processUploadedBlob(name: string, data: Buffer): Promise<void>;
  handleOrderEvent(event: { orderId: string }, messageId: string): Promise<void>;
  projectOrderChanges(docs: OrderChange[]): Promise<void>;
}

/** 隔離（検証エラー）キューへの出力バインド。connection は上の ID ベースの接頭辞。 */
export const invalidWorkItemsOutput = output.storageQueue({ queueName: 'work-items-invalid', connection: 'QueueStorage' });

/** host.json の extensions.queues.maxDequeueCount（既定 5）と合わせる。超えると <queue>-poison へ自動で移る。 */
export const MAX_DEQUEUE_COUNT = 5;

export function parseWorkItem(raw: unknown): WorkItem | undefined {
  // キュー トリガーは JSON の文字列を自動でオブジェクトにする（JSON でなければ文字列のまま来る）
  const v = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || (o.kind !== 'resize' && o.kind !== 'notify') || !o.payload || typeof o.payload !== 'object') return undefined;
  return o as unknown as WorkItem;
}

export function createTriggerHandlers(deps: TriggerDeps) {
  return {
    /** 毎晩 3:00（WEBSITE_TIME_ZONE 未設定なら UTC。Linux の従量課金では TZ を変えられないので UTC で書く）。 */
    nightlyCleanup: async (timer: Timer, ctx: InvocationContext): Promise<void> => {
      // isPastDue: アプリの停止・再起動などで予定時刻を過ぎてから起動された。二重実行しても安全な処理にしておく。
      if (timer.isPastDue) ctx.warn(`予定時刻を過ぎて実行されました（前回: ${timer.scheduleStatus?.last ?? '不明'}）`);
      const removed = await deps.runNightlyCleanup(new Date());
      ctx.log(`クリーンアップ完了: ${removed} 件`);
    },

    /**
     * キューのメッセージ。例外を投げると再試行され、maxDequeueCount 回失敗すると <queue>-poison へ移る。
     * 何度やっても通らない入力（検証エラー）は例外にせず、隔離キューへ送って完了扱いにする（再試行の無駄を省く）。
     */
    workItem: async (raw: unknown, ctx: InvocationContext): Promise<void> => {
      const dequeueCount = Number(ctx.triggerMetadata?.dequeueCount ?? 1);
      const item = parseWorkItem(raw);
      if (!item) {
        ctx.warn('不正なメッセージを隔離キューへ送ります');
        ctx.extraOutputs.set(invalidWorkItemsOutput, { reason: 'invalid-schema', raw, messageId: ctx.triggerMetadata?.id, at: new Date().toISOString() });
        return;
      }
      try {
        await deps.processWorkItem(item);
      } catch (e) {
        if (dequeueCount >= MAX_DEQUEUE_COUNT) ctx.error(`最後の再試行も失敗しました。有害メッセージ キューへ移ります: ${item.id}`, e);
        else ctx.warn(`処理に失敗しました（${dequeueCount}/${MAX_DEQUEUE_COUNT} 回目）。再試行されます: ${item.id}`);
        throw e;
      }
    },

    /** 有害メッセージ キュー（work-items-poison）の監視。通知だけして完了させる（ここでまた失敗させない）。 */
    workItemPoison: async (raw: unknown, ctx: InvocationContext): Promise<void> => {
      ctx.error('有害メッセージ（手動で確認が必要）', { id: ctx.triggerMetadata?.id, raw });
    },

    /** Blob の作成（Event Grid 経由）。同じ Blob で複数回呼ばれることがあるので処理は冪等に。 */
    uploadedBlob: async (blob: unknown, ctx: InvocationContext): Promise<void> => {
      const name = String(ctx.triggerMetadata?.name ?? '');
      if (!name) throw new Error('triggerMetadata.name がありません');
      const data = Buffer.isBuffer(blob) ? blob : Buffer.from(blob as Uint8Array);
      await deps.processUploadedBlob(name, data);
    },

    /** Service Bus キュー。例外 → abandon → 再配信（maxDeliveryCount 超で配信不能キュー）。 */
    orderEvent: async (message: unknown, ctx: InvocationContext): Promise<void> => {
      const messageId = String(ctx.triggerMetadata?.messageId ?? '');
      const deliveryCount = Number(ctx.triggerMetadata?.deliveryCount ?? 1);
      const body = message as { orderId?: unknown };
      if (typeof body?.orderId !== 'string') {
        // 検証エラーは再試行しても通らない。例外にすると maxDeliveryCount 回ムダに再配信されるので、記録して完了させる。
        ctx.error(`orderId のないメッセージを破棄します: messageId=${messageId}`);
        return;
      }
      if (deliveryCount > 1) ctx.warn(`再配信 ${deliveryCount} 回目: messageId=${messageId}`);
      await deps.handleOrderEvent({ orderId: body.orderId }, messageId);
    },

    /** Cosmos DB の変更フィード（作成・更新。削除は流れないので論理削除 + TTL にする）。 */
    orderChanges: async (documents: unknown[], ctx: InvocationContext): Promise<void> => {
      const docs = documents as OrderChange[];
      ctx.log(`変更 ${docs.length} 件`);
      // 例外を投げるとこのバッチを retry ポリシーに従って再試行し、それでも失敗すればリースのチェックポイントは進む（取りこぼしに注意）
      await deps.projectOrderChanges(docs);
    },
  };
}

/** 関数を登録する（エントリーポイントから 1 回呼ぶ）。 */
export function registerTriggerFunctions(deps: TriggerDeps): void {
  const h = createTriggerHandlers(deps);
  app.timer('nightlyCleanup', {
    schedule: '0 0 3 * * *', // 秒 分 時 日 月 曜日（6 フィールド）
    runOnStartup: false, // true にすると再起動・スケールのたびに実行される（本番では使わない）
    retry: { strategy: 'exponentialBackoff', maxRetryCount: 3, minimumInterval: { seconds: 30 }, maximumInterval: { minutes: 5 } },
    handler: h.nightlyCleanup,
  });
  app.storageQueue('workItem', { queueName: 'work-items', connection: 'QueueStorage', extraOutputs: [invalidWorkItemsOutput], handler: h.workItem });
  app.storageQueue('workItemPoison', { queueName: 'work-items-poison', connection: 'QueueStorage', handler: h.workItemPoison });
  app.storageBlob('uploadedBlob', { path: 'uploads/{name}', connection: 'BlobStorage', source: 'EventGrid', handler: h.uploadedBlob });
  app.serviceBusQueue('orderEvent', { queueName: 'orders', connection: 'ServiceBusConnection', handler: h.orderEvent });
  app.cosmosDB('orderChanges', {
    connection: 'CosmosDB',
    databaseName: 'shop',
    containerName: 'orders',
    // リース コンテナーは IaC で先に作る（パーティションキー /id）。データプレーン RBAC ではコンテナーを作れないので false。
    leaseContainerName: 'leases',
    leaseContainerPrefix: 'orderChanges-', // 同じ監視対象を複数の関数で読むときに区別する
    createLeaseContainerIfNotExists: false,
    startFromBeginning: false,
    maxItemsPerInvocation: 100,
    retry: { strategy: 'fixedDelay', maxRetryCount: 5, delayInterval: { seconds: 10 } },
    handler: h.orderChanges,
  });
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return undefined; }
}
