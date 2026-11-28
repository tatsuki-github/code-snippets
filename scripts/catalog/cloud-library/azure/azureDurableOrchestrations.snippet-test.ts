import { HttpRequest, InvocationContext } from '@azure/functions';
import type { DurableClient, OrchestrationContext } from 'durable-functions';
import { describe, expect, it } from 'vitest';
import { ACTIVITIES, ORCHESTRATORS, fanOutOrchestrator, orderChainOrchestrator, startOrderHandler, tenantsOrchestrator } from './azureDurableOrchestrations';

/** 偽のタスク（何を呼んだかだけを持つ）。 */
type FakeTask =
  | { kind: 'activity'; name: string; input: unknown; retry?: { maxNumberOfAttempts: number } }
  | { kind: 'sub'; name: string; input: unknown; instanceId?: string }
  | { kind: 'all'; tasks: FakeTask[] };

/** オーケストレーターのジェネレーターを偽の context で最後まで動かす。resolve が各タスクの結果を返す（throw で失敗）。 */
function runOrchestrator<R>(
  orchestrator: (ctx: OrchestrationContext) => Generator<unknown, R, unknown>,
  input: unknown,
  resolve: (t: Exclude<FakeTask, { kind: 'all' }>) => unknown,
) {
  const calls: FakeTask[] = [];
  const statuses: unknown[] = [];
  const allSizes: number[] = [];
  const ctx = {
    log: () => {},
    df: {
      instanceId: 'parent-1',
      isReplaying: false,
      currentUtcDateTime: new Date('2026-11-28T00:00:00Z'),
      getInput: () => input,
      callActivity: (name: string, i: unknown): FakeTask => ({ kind: 'activity', name, input: i }),
      callActivityWithRetry: (name: string, retry: { maxNumberOfAttempts: number }, i: unknown): FakeTask => ({ kind: 'activity', name, input: i, retry }),
      callSubOrchestratorWithRetry: (name: string, _r: unknown, i: unknown, instanceId?: string): FakeTask => ({ kind: 'sub', name, input: i, instanceId }),
      setCustomStatus: (s: unknown) => statuses.push(s),
      Task: { all: (tasks: FakeTask[]): FakeTask => ({ kind: 'all', tasks }) },
    },
  } as unknown as OrchestrationContext;
  const gen = orchestrator(ctx);
  const exec = (t: FakeTask): unknown => {
    if (t.kind === 'all') { allSizes.push(t.tasks.length); return t.tasks.map(exec); }
    calls.push(t);
    return resolve(t);
  };
  let step = gen.next();
  while (!step.done) {
    let value: unknown, error: unknown, failed = false;
    try { value = exec(step.value as FakeTask); } catch (e) { error = e; failed = true; }
    step = failed ? gen.throw(error) : gen.next(value);
  }
  return { result: step.value, calls, statuses, allSizes };
}

describe('orderChainOrchestrator', () => {
  const ok = (t: { name: string }) => ({ reserveStock: 'r-1', chargePayment: 'p-1' } as Record<string, string>)[t.name] ?? null;
  it('順に呼び、前の結果を次へ渡す。時刻は currentUtcDateTime', () => {
    const { result, calls } = runOrchestrator(orderChainOrchestrator, { orderId: 'o1', amount: 100 }, ok);
    expect(calls.map((c) => (c as { name: string }).name)).toEqual([ACTIVITIES.validateOrder, ACTIVITIES.reserveStock, ACTIVITIES.chargePayment, ACTIVITIES.sendReceipt]);
    expect((calls[2] as { input: unknown }).input).toEqual({ orderId: 'o1', amount: 100, reservationId: 'r-1' });
    expect((calls[1] as { retry?: { maxNumberOfAttempts: number } }).retry?.maxNumberOfAttempts).toBe(5);
    expect((calls[0] as { retry?: unknown }).retry).toBeUndefined();
    expect(result).toEqual({ orderId: 'o1', reservationId: 'r-1', paymentId: 'p-1', completedAt: '2026-11-28T00:00:00.000Z' });
  });
  it('決済の失敗で在庫の引当を戻してから失敗する', () => {
    const calls: { name: string; input: unknown }[] = [];
    expect(() => runOrchestrator(orderChainOrchestrator, { orderId: 'o1', amount: 100 }, (t) => {
      calls.push(t as { name: string; input: unknown });
      if (t.name === ACTIVITIES.chargePayment) throw new Error('カード拒否');
      return ok(t);
    })).toThrow('カード拒否');
    expect(calls.at(-1)).toMatchObject({ name: ACTIVITIES.reserveStock, input: { release: true, reservationId: 'r-1' } });
  });
});

describe('fanOutOrchestrator', () => {
  it('同時実行数の上限ごとに Task.all で待ち、進捗を customStatus に出す', () => {
    const ids = Array.from({ length: 23 }, (_, i) => `i${i}`);
    const { result, allSizes, statuses } = runOrchestrator(fanOutOrchestrator, { batchId: 'b1', maxConcurrency: 10 }, (t) => {
      if (t.name === ACTIVITIES.listItems) return ids;
      if (t.name === ACTIVITIES.processItem) return { id: t.input, ok: t.input !== 'i7' };
      return 'summary';
    });
    expect(allSizes).toEqual([10, 10, 3]);
    expect(statuses.at(-1)).toEqual({ processed: 23, total: 23 });
    expect(result).toEqual({ batchId: 'b1', processed: 23, failed: ['i7'], summary: 'summary' });
  });
  it('上限は 1〜100 に丸める。0 件でも完了する', () => {
    const { allSizes } = runOrchestrator(fanOutOrchestrator, { batchId: 'b', maxConcurrency: 1000 }, (t) => (t.name === ACTIVITIES.listItems ? Array.from({ length: 150 }, (_, i) => String(i)) : { id: 'x', ok: true }));
    expect(allSizes).toEqual([100, 50]);
    expect(runOrchestrator(fanOutOrchestrator, { batchId: 'b' }, (t) => (t.name === ACTIVITIES.listItems ? [] : 's')).result).toMatchObject({ processed: 0 });
  });
});

describe('tenantsOrchestrator', () => {
  it('テナントごとに決定的な instanceId で子を起動する', () => {
    const { result, calls } = runOrchestrator(tenantsOrchestrator, { tenants: ['a', 'b'] }, (t) => ({ batchId: (t.input as { batchId: string }).batchId, processed: 1, failed: [], summary: null }));
    expect(calls.map((c) => [c.kind, (c as { name: string }).name, (c as { instanceId?: string }).instanceId])).toEqual([['sub', ORCHESTRATORS.fanOut, 'parent-1:a'], ['sub', ORCHESTRATORS.fanOut, 'parent-1:b']]);
    expect(Object.keys(result)).toEqual(['a', 'b']);
  });
});

describe('startOrderHandler', () => {
  function fakeClient(status?: string) {
    const started: unknown[] = [];
    const client = {
      getStatus: async () => (status ? { runtimeStatus: status } : undefined),
      startNew: async (name: string, o: unknown) => { started.push({ name, o }); return 'order-o1'; },
      createCheckStatusResponse: (_req: unknown, id: string) => ({ status: 202, jsonBody: { id, statusQueryGetUri: `https://x/runtime/webhooks/durabletask/instances/${id}` } }),
    };
    return { client: client as unknown as DurableClient, started };
  }
  const req = (orderId: string, body: unknown) => new HttpRequest({ method: 'POST', url: `http://localhost/api/orders/${orderId}/process`, params: { orderId }, body: { string: JSON.stringify(body) }, headers: { 'content-type': 'application/json' } });
  const ctx = () => new InvocationContext({ logHandler: () => {} });

  it('注文 ID から instanceId を作って開始し、202 を返す', async () => {
    const { client, started } = fakeClient();
    const res = await startOrderHandler(req('o1', { amount: 1200 }), client, ctx());
    expect(started).toEqual([{ name: ORCHESTRATORS.orderChain, o: { instanceId: 'order-o1', input: { orderId: 'o1', amount: 1200 } } }]);
    expect((res as { status: number }).status).toBe(202);
  });
  it('実行中なら 409、入力が不正なら 400 / 422、完了済みなら再実行できる', async () => {
    expect(((await startOrderHandler(req('o1', { amount: 1 }), fakeClient('Running').client, ctx())) as { status: number }).status).toBe(409);
    expect(((await startOrderHandler(req('../x', { amount: 1 }), fakeClient().client, ctx())) as { status: number }).status).toBe(400);
    expect(((await startOrderHandler(req('o1', { amount: -1 }), fakeClient().client, ctx())) as { status: number }).status).toBe(422);
    const done = fakeClient('Completed');
    await startOrderHandler(req('o1', { amount: 1 }), done.client, ctx());
    expect(done.started).toHaveLength(1);
  });
});
