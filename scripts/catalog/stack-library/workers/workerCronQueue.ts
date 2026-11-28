/**
 * Hono アプリ・Cron Triggers（scheduled）・Queues（producer と consumer）を 1 つの Worker に同居させる export default の形。
 *
 * - fetch: Hono アプリ。POST /jobs で検証済みのジョブを Queue に積む（1 件は send、複数は sendBatch。100 件ずつ）。
 * - scheduled: controller.cron（wrangler.json の triggers.crons の文字列そのもの）で処理を選ぶ。未登録の cron は例外にする。
 *   Cron の時刻は UTC（日本時間 03:00 は "0 18 * * *"）。
 * - queue: メッセージごとに zod で検証 → 種類ごとのハンドラー。成功は ack、失敗は retry（指数バックオフの delaySeconds）、
 *   形式が不正なものは何度やり直しても直らないので ack して捨て、console.error に残す（ポイズンメッセージ）。
 *   max_retries を超えたものは dead_letter_queue に移る（consumer の設定）。並列数は concurrency で絞る。
 *
 * wrangler.json に足す設定（例）:
 *   "triggers": { "crons": ["0 * * * *", "0 18 * * *"] },
 *   "queues": {
 *     "producers": [{ "binding": "JOBS", "queue": "jobs" }],
 *     "consumers": [{ "queue": "jobs", "max_batch_size": 10, "max_batch_timeout": 5, "max_retries": 5, "dead_letter_queue": "jobs-dlq" }]
 *   }
 * キューの作成: npx wrangler queues create jobs && npx wrangler queues create jobs-dlq
 * ローカル確認: npx wrangler dev --test-scheduled → curl "http://localhost:8787/__scheduled?cron=0+18+*+*+*"
 *
 * 注意: 配信は少なくとも 1 回（同じメッセージが 2 回来ることがある）なので、ハンドラーは冪等にする。
 * Queues は有料プラン（Workers Paid）で使える。1 メッセージは 128 KB まで、sendBatch は 100 件・合計 256 KB まで。
 */
import { Hono } from 'hono';
import type { ExecutionContext, Message, MessageBatch, Queue, ScheduledController } from '@cloudflare/workers-types';
import { z } from 'zod';

export const JobMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('send-reminder'), itemId: z.uuid(), ownerId: z.string().min(1).max(128) }),
  z.object({ type: z.literal('cleanup'), olderThanDays: z.number().int().min(1).max(365) }),
]);
export type JobMessage = z.infer<typeof JobMessage>;

/** この Worker が必要とする Bindings の最小形。アプリ側で D1 などを足した型を Env に渡す。 */
export type QueueBindings = { JOBS: Queue<JobMessage> };

export type JobHandlers<Env> = {
  [K in JobMessage['type']]: (job: Extract<JobMessage, { type: K }>, env: Env, meta: { id: string; attempts: number }) => Promise<void>;
};
export type CronHandler<Env> = (env: Env, info: { cron: string; scheduledTime: Date }, ctx: ExecutionContext) => Promise<void>;

export type WorkerOptions<Env extends QueueBindings> = {
  app?: Hono<{ Bindings: Env }>;
  crons: Record<string, CronHandler<Env>>;
  jobs: JobHandlers<Env>;
  /** 再試行の待ち時間 = min(base * 2^(attempts-1), max) 秒。既定 base 10・max 900。 */
  retry?: { baseDelaySeconds?: number; maxDelaySeconds?: number };
  /** 1 バッチ内で同時に処理する数（既定 5）。D1 や外部 API の負荷に合わせる。 */
  concurrency?: number;
};

export const MAX_SEND_BATCH = 100;

/** ジョブを積む（検証してから）。100 件ずつ sendBatch に分ける。 */
export async function enqueueJobs(queue: Queue<JobMessage>, jobs: unknown[], options: { delaySeconds?: number } = {}): Promise<number> {
  const parsed = jobs.map((j) => JobMessage.parse(j));
  if (parsed.length === 1) {
    await queue.send(parsed[0]!, { contentType: 'json', delaySeconds: options.delaySeconds });
    return 1;
  }
  for (let i = 0; i < parsed.length; i += MAX_SEND_BATCH) {
    await queue.sendBatch(
      parsed.slice(i, i + MAX_SEND_BATCH).map((body) => ({ body, contentType: 'json' as const })),
      { delaySeconds: options.delaySeconds },
    );
  }
  return parsed.length;
}

export function retryDelaySeconds(attempts: number, base = 10, max = 900): number {
  return Math.min(base * 2 ** Math.max(attempts - 1, 0), max);
}

async function runWithConcurrency<T>(items: readonly T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, async () => {
    while (next < items.length) await fn(items[next++]!);
  });
  await Promise.all(workers);
}

/** fetch・scheduled・queue をまとめた Worker の定義を作る。`export default defineWorker({...})` で使う。 */
export function defineWorker<Env extends QueueBindings>(options: WorkerOptions<Env>) {
  const app = options.app ?? new Hono<{ Bindings: Env }>();
  const base = options.retry?.baseDelaySeconds ?? 10;
  const max = options.retry?.maxDelaySeconds ?? 900;

  // ジョブを積むエンドポイント（本番では認証を掛ける。honoWorkerApi の bearerJwt など）
  app.post('/jobs', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: 'invalid_json', message: '本文が JSON ではない' } }, 400);
    }
    const list = Array.isArray(body) ? body : [body];
    if (list.length === 0 || list.length > 1000) return c.json({ error: { code: 'invalid_request', message: 'ジョブは 1〜1000 件' } }, 400);
    const checked = list.map((j) => JobMessage.safeParse(j));
    const bad = checked.findIndex((r) => !r.success);
    if (bad >= 0) return c.json({ error: { code: 'invalid_request', message: `${bad} 件目のジョブの形式が不正` } }, 400);
    const count = await enqueueJobs(c.env.JOBS, list);
    return c.json({ enqueued: count }, 202);
  });

  async function handleMessage(message: Message<unknown>, env: Env) {
    const parsed = JobMessage.safeParse(message.body);
    if (!parsed.success) {
      console.error('形式が不正なメッセージを捨てる', { id: message.id, issues: parsed.error.issues.map((i) => i.message) });
      message.ack();
      return;
    }
    const job = parsed.data;
    try {
      const handler = options.jobs[job.type] as (job: JobMessage, env: Env, meta: { id: string; attempts: number }) => Promise<void>;
      await handler(job, env, { id: message.id, attempts: message.attempts });
      message.ack();
    } catch (err) {
      const delaySeconds = retryDelaySeconds(message.attempts, base, max);
      console.warn('ジョブが失敗。再試行する', { id: message.id, type: job.type, attempts: message.attempts, delaySeconds, error: String(err) });
      message.retry({ delaySeconds });
    }
  }

  return {
    fetch: (request: Request, env: Env, ctx: ExecutionContext) => app.fetch(request, env, ctx),

    async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
      const handler = options.crons[controller.cron];
      if (!handler) throw new Error(`未登録の cron: ${controller.cron}`);
      await handler(env, { cron: controller.cron, scheduledTime: new Date(controller.scheduledTime) }, ctx);
    },

    async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
      // ack / retry を 1 件ずつ呼ぶので、1 件の失敗でバッチ全体が再配信されることはない
      await runWithConcurrency(batch.messages, options.concurrency ?? 5, (m) => handleMessage(m, env));
    },
  };
}
