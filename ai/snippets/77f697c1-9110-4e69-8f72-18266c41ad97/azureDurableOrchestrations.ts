/**
 * Durable Functions（durable-functions 3.x・Node.js v4 モデル）のオーケストレーション パターン。
 * - 関数チェーン（順に実行し、前の結果を次へ）
 * - ファンアウト / ファンイン（同時実行数の上限つき。上限ごとのまとまりで Task.all）
 * - アクティビティの再試行（RetryOptions: 初回間隔・回数・バックオフ係数・最大間隔）
 * - サブオーケストレーション（テナントごとに子のインスタンスを決定的な ID で起動）
 * - HTTP スターター（createCheckStatusResponse で 202 + 状態確認 URL。instanceId による重複起動の防止）
 *
 * 決定性の注意（オーケストレーターは履歴から何度も再生される）:
 * - 現在時刻は new Date() ではなく context.df.currentUtcDateTime。乱数・UUID・環境変数・I/O（fetch / DB）はアクティビティで行う。
 * - ログは context.df.isReplaying が false のときだけ出す（再生のたびに重複する）。
 * - コードを変えるとき、実行中のインスタンスの「呼び出し順」が変わらないようにする（変えるなら新しい名前のオーケストレーターを作る）。
 */
import * as df from 'durable-functions';
import type { OrchestrationContext, DurableClient } from 'durable-functions';
import type { HttpRequest, HttpResponse, HttpResponseInit, InvocationContext } from '@azure/functions';

type Task = df.Task;

export const ACTIVITIES = {
  validateOrder: 'validateOrder',
  reserveStock: 'reserveStock',
  chargePayment: 'chargePayment',
  sendReceipt: 'sendReceipt',
  listItems: 'listItems',
  processItem: 'processItem',
  summarize: 'summarize',
} as const;

export const ORCHESTRATORS = { orderChain: 'orderChainOrchestrator', fanOut: 'fanOutOrchestrator', tenants: 'tenantsOrchestrator' } as const;

/** 一時的な失敗に備えた再試行: 5 秒 → 10 秒 → 20 秒 …（最大 1 分間隔）で計 5 回まで、全体で 10 分まで。 */
export function defaultRetry(): df.RetryOptions {
  const r = new df.RetryOptions(5_000, 5);
  r.backoffCoefficient = 2;
  r.maxRetryIntervalInMilliseconds = 60_000;
  r.retryTimeoutInMilliseconds = 10 * 60_000;
  return r;
}

export interface OrderInput { orderId: string; amount: number }
export interface OrderResult { orderId: string; reservationId: string; paymentId: string; completedAt: string }

/** 1) 関数チェーン。途中のアクティビティが（再試行のあとも）失敗すると例外がここに届くので、補償処理を書ける。 */
export function* orderChainOrchestrator(context: OrchestrationContext): Generator<Task, OrderResult, unknown> {
  const input = context.df.getInput<OrderInput>();
  const retry = defaultRetry();
  yield context.df.callActivity(ACTIVITIES.validateOrder, input); // 検証エラーは再試行しても無駄なので再試行なし
  const reservationId = (yield context.df.callActivityWithRetry(ACTIVITIES.reserveStock, retry, input)) as string;
  let paymentId: string;
  try {
    paymentId = (yield context.df.callActivityWithRetry(ACTIVITIES.chargePayment, retry, { ...input, reservationId })) as string;
  } catch (e) {
    // 補償: 在庫の引当を戻す（これも冪等なアクティビティにする）
    yield context.df.callActivityWithRetry(ACTIVITIES.reserveStock, retry, { ...input, reservationId, release: true });
    throw e;
  }
  yield context.df.callActivityWithRetry(ACTIVITIES.sendReceipt, retry, { orderId: input.orderId, paymentId });
  if (!context.df.isReplaying) context.log(`注文 ${input.orderId} を完了しました`);
  return { orderId: input.orderId, reservationId, paymentId, completedAt: context.df.currentUtcDateTime.toISOString() };
}

export interface FanOutInput { batchId: string; maxConcurrency?: number }
export interface FanOutResult { batchId: string; processed: number; failed: string[]; summary: unknown }

/**
 * 2) ファンアウト / ファンイン。全件を一度に出すと下流（DB・外部 API）を圧迫し、履歴も巨大になるので、
 * maxConcurrency（既定 10）件ずつ Task.all で待つ。1 件の失敗で全体を止めないよう、アクティビティ側で結果に包んで返す。
 * 件数が数千を超えるなら、まとまりごとにサブオーケストレーションへ分ける（1 インスタンスの履歴を小さく保つ）。
 */
export function* fanOutOrchestrator(context: OrchestrationContext): Generator<Task, FanOutResult, unknown> {
  const input = context.df.getInput<FanOutInput>();
  const limit = Math.max(1, Math.min(input.maxConcurrency ?? 10, 100));
  const retry = defaultRetry();
  const ids = (yield context.df.callActivity(ACTIVITIES.listItems, input.batchId)) as string[];
  const results: { id: string; ok: boolean }[] = [];
  for (let i = 0; i < ids.length; i += limit) {
    const chunk = ids.slice(i, i + limit);
    const done = (yield context.df.Task.all(chunk.map((id) => context.df.callActivityWithRetry(ACTIVITIES.processItem, retry, id)))) as { id: string; ok: boolean }[];
    results.push(...done);
    context.df.setCustomStatus({ processed: results.length, total: ids.length }); // 状態確認 URL の customStatus で進捗が見える
  }
  const summary = yield context.df.callActivity(ACTIVITIES.summarize, { batchId: input.batchId, results });
  return { batchId: input.batchId, processed: results.length, failed: results.filter((r) => !r.ok).map((r) => r.id), summary };
}

/** 3) サブオーケストレーション。子の instanceId を親から決定的に作ると、親の再生で二重に起動されない。 */
export function* tenantsOrchestrator(context: OrchestrationContext): Generator<Task, Record<string, FanOutResult>, unknown> {
  const { tenants, maxConcurrency } = context.df.getInput<{ tenants: string[]; maxConcurrency?: number }>();
  const tasks = tenants.map((t) =>
    context.df.callSubOrchestratorWithRetry(ORCHESTRATORS.fanOut, defaultRetry(), { batchId: t, maxConcurrency }, `${context.df.instanceId}:${t}`),
  );
  const results = (yield context.df.Task.all(tasks)) as FanOutResult[];
  return Object.fromEntries(tenants.map((t, i) => [t, results[i]!]));
}

/**
 * 4) HTTP スターター: POST /api/orders/{orderId}/process
 * instanceId を業務キー（注文 ID）から作り、実行中なら 409 を返す（二重送信で 2 本走らせない）。
 * 応答は 202 + Location / 状態確認・終了・イベント送信の URL（createCheckStatusResponse）。
 */
export async function startOrderHandler(request: HttpRequest, client: DurableClient, context: InvocationContext): Promise<HttpResponse | HttpResponseInit> {
  const orderId = request.params.orderId ?? '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(orderId)) return { status: 400, jsonBody: { title: 'orderId の形式が不正です' } };
  let body: { amount?: unknown };
  try { body = (await request.json()) as { amount?: unknown }; } catch { return { status: 400, jsonBody: { title: 'JSON の形式が不正です' } }; }
  if (typeof body.amount !== 'number' || !(body.amount > 0)) return { status: 422, jsonBody: { title: 'amount は正の数にしてください' } };
  const instanceId = `order-${orderId}`;
  const existing = await client.getStatus(instanceId).catch(() => undefined); // 存在しないインスタンスでは undefined / 例外になりうる
  const running: string[] = [df.OrchestrationRuntimeStatus.Pending, df.OrchestrationRuntimeStatus.Running, df.OrchestrationRuntimeStatus.ContinuedAsNew];
  if (existing?.runtimeStatus && running.includes(existing.runtimeStatus)) {
    return { status: 409, jsonBody: { title: 'この注文はすでに処理中です', instanceId } };
  }
  await client.startNew(ORCHESTRATORS.orderChain, { instanceId, input: { orderId, amount: body.amount } satisfies OrderInput });
  context.log(`オーケストレーションを開始しました: ${instanceId}`);
  return client.createCheckStatusResponse(request, instanceId);
}

export type ActivityImpl = (input: unknown, context: InvocationContext) => Promise<unknown>;

/** 登録。アクティビティの実装（I/O をするところ）を注入する。アクティビティは「少なくとも 1 回」実行されるので冪等に書く。 */
export function registerDurableFunctions(activities: Record<keyof typeof ACTIVITIES, ActivityImpl>): void {
  df.app.orchestration(ORCHESTRATORS.orderChain, orderChainOrchestrator);
  df.app.orchestration(ORCHESTRATORS.fanOut, fanOutOrchestrator);
  df.app.orchestration(ORCHESTRATORS.tenants, tenantsOrchestrator);
  for (const [key, name] of Object.entries(ACTIVITIES) as [keyof typeof ACTIVITIES, string][]) {
    df.app.activity(name, { handler: activities[key] });
  }
  df.app.client.http('startOrder', { route: 'orders/{orderId}/process', methods: ['POST'], authLevel: 'function', handler: startOrderHandler });
}
