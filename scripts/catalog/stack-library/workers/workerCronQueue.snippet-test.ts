/**
 * workerCronQueue のテスト。偽の Queue（送ったものを記録）・ScheduledController・MessageBatch（ack / retry を記録）で
 * fetch・scheduled・queue の 3 つのハンドラーを直接呼ぶ。
 */
import { Hono } from 'hono';
import type { ExecutionContext, Message, MessageBatch, Queue, ScheduledController } from '@cloudflare/workers-types';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SEND_BATCH, defineWorker, enqueueJobs, retryDelaySeconds, type JobMessage } from './workerCronQueue';

type Env = { JOBS: Queue<JobMessage>; APP_NAME: string };

function fakeQueue() {
  const sent: { body: unknown; options: unknown }[] = [];
  const batches: { messages: unknown[]; options: unknown }[] = [];
  const queue = {
    send: vi.fn(async (body: unknown, options?: unknown) => {
      sent.push({ body, options });
      return { metadata: { metrics: { backlogCount: 0, backlogBytes: 0 } } };
    }),
    sendBatch: vi.fn(async (messages: Iterable<unknown>, options?: unknown) => {
      batches.push({ messages: [...messages], options });
      return { metadata: { metrics: { backlogCount: 0, backlogBytes: 0 } } };
    }),
    metrics: vi.fn(),
  };
  return { queue: queue as unknown as Queue<JobMessage>, sent, batches };
}

function fakeMessage(body: unknown, attempts = 1) {
  const state = { acked: false, retried: undefined as undefined | { delaySeconds?: number } };
  const message = {
    id: `m-${Math.random().toString(36).slice(2)}`,
    timestamp: new Date(),
    body,
    attempts,
    ack: () => void (state.acked = true),
    retry: (o?: { delaySeconds?: number }) => void (state.retried = o ?? {}),
  };
  return { message: message as unknown as Message<unknown>, state };
}

const batchOf = (messages: Message<unknown>[]) =>
  ({ messages, queue: 'jobs', metadata: { metrics: { backlogCount: 0, backlogBytes: 0 } }, ackAll() {}, retryAll() {} }) as unknown as MessageBatch<unknown>;
const ctx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext;
const ITEM = '6f1c2b8e-3d4a-4e5f-9a0b-1c2d3e4f5a6b';

function setup(overrides: Partial<Parameters<typeof defineWorker<Env>>[0]> = {}) {
  const { queue, sent, batches } = fakeQueue();
  const env: Env = { JOBS: queue, APP_NAME: 'test' };
  const handled: string[] = [];
  const worker = defineWorker<Env>({
    app: new Hono<{ Bindings: Env }>().get('/healthz', (c) => c.json({ ok: true, app: c.env.APP_NAME })),
    crons: {
      '0 18 * * *': async (e, info) => {
        handled.push(`cron:${info.cron}:${info.scheduledTime.toISOString()}`);
        await enqueueJobs(e.JOBS, [{ type: 'cleanup', olderThanDays: 30 }]);
      },
    },
    jobs: {
      'send-reminder': async (job) => void handled.push(`reminder:${job.itemId}`),
      cleanup: async (job) => {
        if (job.olderThanDays === 99) throw new Error('一時的な失敗');
        handled.push(`cleanup:${job.olderThanDays}`);
      },
    },
    ...overrides,
  });
  return { worker, env, sent, batches, handled };
}

describe('workerCronQueue', () => {
  it('fetch は Hono アプリにそのまま渡す', async () => {
    const { worker, env } = setup();
    const res = await worker.fetch(new Request('http://w.test/healthz'), env, ctx);
    expect(await res.json()).toEqual({ ok: true, app: 'test' });
  });

  it('POST /jobs は検証してから積む（1 件は send、複数は sendBatch）', async () => {
    const { worker, env, sent, batches } = setup();
    const post = (body: unknown) => worker.fetch(new Request('http://w.test/jobs', { method: 'POST', body: JSON.stringify(body) }), env, ctx);
    const one = await post({ type: 'send-reminder', itemId: ITEM, ownerId: 'u1' });
    expect(one.status).toBe(202);
    expect(sent).toEqual([{ body: { type: 'send-reminder', itemId: ITEM, ownerId: 'u1' }, options: { contentType: 'json', delaySeconds: undefined } }]);
    expect((await post([{ type: 'cleanup', olderThanDays: 1 }, { type: 'cleanup', olderThanDays: 2 }])).status).toBe(202);
    expect(batches[0]?.messages).toHaveLength(2);
    // 形式の誤り・空・JSON でない本文は 400 で、何も積まない
    expect((await post({ type: 'cleanup', olderThanDays: 0 })).status).toBe(400);
    expect((await post({ type: 'unknown' })).status).toBe(400);
    expect((await post([])).status).toBe(400);
    const notJson = await worker.fetch(new Request('http://w.test/jobs', { method: 'POST', body: '{' }), env, ctx);
    expect(notJson.status).toBe(400);
    expect(sent).toHaveLength(1);
  });

  it('enqueueJobs は 100 件ずつ分ける', async () => {
    const { queue, batches } = fakeQueue();
    const jobs = Array.from({ length: 250 }, (_, i) => ({ type: 'cleanup', olderThanDays: (i % 365) + 1 }));
    expect(await enqueueJobs(queue, jobs, { delaySeconds: 60 })).toBe(250);
    expect(batches.map((b) => b.messages.length)).toEqual([MAX_SEND_BATCH, MAX_SEND_BATCH, 50]);
    expect(batches[0]?.options).toEqual({ delaySeconds: 60 });
    await expect(enqueueJobs(queue, [{ type: 'cleanup' }])).rejects.toThrow();
  });

  it('scheduled は cron の文字列で処理を選ぶ（未登録は例外）', async () => {
    const { worker, env, handled, sent } = setup();
    const controller = (cron: string) => ({ cron, scheduledTime: Date.parse('2026-11-28T18:00:00Z'), noRetry() {} }) as ScheduledController;
    await worker.scheduled(controller('0 18 * * *'), env, ctx);
    expect(handled).toEqual(['cron:0 18 * * *:2026-11-28T18:00:00.000Z']);
    expect(sent[0]?.body).toEqual({ type: 'cleanup', olderThanDays: 30 });
    await expect(worker.scheduled(controller('*/5 * * * *'), env, ctx)).rejects.toThrow('未登録の cron');
  });

  it('queue: 成功は ack、失敗は指数バックオフで retry、形式の不正は ack して捨てる', async () => {
    const { worker, env, handled } = setup({ retry: { baseDelaySeconds: 5, maxDelaySeconds: 60 } });
    const ok = fakeMessage({ type: 'send-reminder', itemId: ITEM, ownerId: 'u1' });
    const fail = fakeMessage({ type: 'cleanup', olderThanDays: 99 }, 3);
    const poison = fakeMessage({ type: 'send-reminder', itemId: 'not-uuid' });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await worker.queue(batchOf([ok.message, fail.message, poison.message]), env);
    expect(ok.state).toEqual({ acked: true, retried: undefined });
    expect(fail.state).toEqual({ acked: false, retried: { delaySeconds: 20 } });
    expect(poison.state).toEqual({ acked: true, retried: undefined });
    expect(handled).toEqual([`reminder:${ITEM}`]);
    expect(errSpy).toHaveBeenCalledTimes(1);
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('queue: 同時に処理する数を concurrency で絞る', async () => {
    let running = 0;
    let peak = 0;
    const { worker, env } = setup({
      concurrency: 2,
      jobs: {
        'send-reminder': async () => {
          running++;
          peak = Math.max(peak, running);
          await new Promise((r) => setTimeout(r, 5));
          running--;
        },
        cleanup: async () => {},
      },
    });
    const msgs = Array.from({ length: 6 }, () => fakeMessage({ type: 'send-reminder', itemId: ITEM, ownerId: 'u' }));
    await worker.queue(batchOf(msgs.map((m) => m.message)), env);
    expect(peak).toBe(2);
    expect(msgs.every((m) => m.state.acked)).toBe(true);
  });

  it('再試行の待ち時間は上限で頭打ち', () => {
    expect([1, 2, 3, 4, 10, 20].map((a) => retryDelaySeconds(a))).toEqual([10, 20, 40, 80, 900, 900]);
    expect(retryDelaySeconds(0)).toBe(10);
  });
});
