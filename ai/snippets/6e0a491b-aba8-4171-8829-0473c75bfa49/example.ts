/**
 * 使用例: src/index.ts。HTTP の API・毎晩の掃除（Cron）・リマインダー送信（Queue）を 1 つの Worker にまとめる。
 * wrangler.json には workerCronQueue.ts の先頭にある triggers と queues の設定を足す（D1 は honoWorkerApi の wrangler.json と同じ）。
 */
import { Hono } from 'hono';
import type { D1Database, Queue } from '@cloudflare/workers-types';
import { defineWorker, enqueueJobs, type JobMessage } from './workerCronQueue';

type Env = { DB: D1Database; JOBS: Queue<JobMessage>; NOTIFY_WEBHOOK_URL: string };

const app = new Hono<{ Bindings: Env }>().get('/healthz', (c) => c.json({ status: 'ok' }));

export default defineWorker<Env>({
  app,
  crons: {
    // 毎時: 期限が近い item のリマインダーを積む（処理は Queue 側。Cron は軽く保つ）。due_at 列（ISO 8601 の UTC）がある前提。
    // 時刻は ISO 8601（2026-01-01T00:00:00.000Z）で保存しているので、比較する側も strftime で同じ形にそろえる。
    '0 * * * *': async (env) => {
      const { results } = await env.DB.prepare(
        `SELECT id, owner_id FROM items
         WHERE due_at BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+1 hour') LIMIT 1000`,
      ).all<{ id: string; owner_id: string }>();
      await enqueueJobs(env.JOBS, results.map((r) => ({ type: 'send-reminder', itemId: r.id, ownerId: r.owner_id })));
    },
    // 毎日 03:00（日本時間）= 18:00 UTC: 古いデータの掃除
    '0 18 * * *': async (env) => {
      await enqueueJobs(env.JOBS, [{ type: 'cleanup', olderThanDays: 90 }]);
    },
  },
  jobs: {
    'send-reminder': async (job, env, meta) => {
      // 冪等にする: 同じメッセージ（meta.id）が 2 回来ても、受け手が idempotency-key で重複を弾く前提（弾けない相手なら送信済みを D1 に記録する）
      const res = await fetch(env.NOTIFY_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': meta.id },
        body: JSON.stringify({ itemId: job.itemId, ownerId: job.ownerId }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`通知に失敗: ${res.status}`); // 例外 → retry（指数バックオフ）
    },
    cleanup: async (job, env) => {
      // 1 回で消す件数を絞る（DELETE ... LIMIT は D1 では使えないので副問い合わせで）。残りは次回の Cron で消える。
      await env.DB.prepare(
        "DELETE FROM items WHERE id IN (SELECT id FROM items WHERE updated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?1) LIMIT 5000)",
      )
        .bind(`-${job.olderThanDays} days`)
        .run();
    },
  },
  concurrency: 5,
});
