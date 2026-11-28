import { InvocationContext, type Timer } from '@azure/functions';
import { describe, expect, it } from 'vitest';
import { MAX_DEQUEUE_COUNT, createTriggerHandlers, invalidWorkItemsOutput, parseWorkItem, type TriggerDeps } from './azureFunctionsTriggers';

function deps(o: { failWork?: boolean } = {}) {
  const calls: { fn: string; args: unknown[] }[] = [];
  const d: TriggerDeps = {
    runNightlyCleanup: async (now) => { calls.push({ fn: 'cleanup', args: [now] }); return 3; },
    processWorkItem: async (item) => { calls.push({ fn: 'work', args: [item] }); if (o.failWork) throw new Error('一時的な失敗'); },
    processUploadedBlob: async (name, data) => { calls.push({ fn: 'blob', args: [name, data.toString()] }); },
    handleOrderEvent: async (e, id) => { calls.push({ fn: 'order', args: [e, id] }); },
    projectOrderChanges: async (docs) => { calls.push({ fn: 'changes', args: [docs.length] }); },
  };
  return { d, calls };
}
function ctx(triggerMetadata: Record<string, unknown> = {}) {
  const logs: { level: string; args: unknown[] }[] = [];
  const c = new InvocationContext({ invocationId: 'i1', functionName: 'f', triggerMetadata, logHandler: (level, ...args) => logs.push({ level, args }) });
  return { c, logs };
}
const timer = (isPastDue: boolean): Timer => ({ isPastDue, schedule: { adjustForDST: false }, scheduleStatus: { last: '2026-11-27T03:00:00Z', next: '2026-11-28T03:00:00Z', lastUpdated: '' } });

describe('タイマー', () => {
  it('isPastDue なら警告を出して実行する', async () => {
    const { d, calls } = deps();
    const { c, logs } = ctx();
    await createTriggerHandlers(d).nightlyCleanup(timer(true), c);
    expect(calls[0]!.fn).toBe('cleanup');
    expect(logs.some((l) => l.level === 'warning' && String(l.args[0]).includes('予定時刻を過ぎて'))).toBe(true);
  });
});

describe('ストレージ キュー', () => {
  const valid = { id: 'w1', kind: 'resize', payload: { w: 100 } };
  it('正しいメッセージを処理する（文字列の JSON も受ける）', async () => {
    const { d, calls } = deps();
    await createTriggerHandlers(d).workItem(JSON.stringify(valid), ctx({ dequeueCount: 1 }).c);
    expect(calls).toEqual([{ fn: 'work', args: [valid] }]);
  });
  it('不正なメッセージは例外にせず、隔離キューへ出力する', async () => {
    const { d, calls } = deps();
    const { c } = ctx({ dequeueCount: 1, id: 'q-1' });
    await createTriggerHandlers(d).workItem('not json', c);
    expect(calls).toHaveLength(0);
    expect(c.extraOutputs.get(invalidWorkItemsOutput)).toMatchObject({ reason: 'invalid-schema', raw: 'not json', messageId: 'q-1' });
  });
  it('一時的な失敗は例外を投げて再試行させ、最後の回は error で記録する', async () => {
    const { d } = deps({ failWork: true });
    const first = ctx({ dequeueCount: 1 });
    await expect(createTriggerHandlers(d).workItem(valid, first.c)).rejects.toThrow('一時的な失敗');
    expect(first.logs.map((l) => l.level)).toContain('warning');
    const last = ctx({ dequeueCount: MAX_DEQUEUE_COUNT });
    await expect(createTriggerHandlers(d).workItem(valid, last.c)).rejects.toThrow();
    expect(last.logs.some((l) => l.level === 'error' && String(l.args[0]).includes('有害メッセージ'))).toBe(true);
  });
  it('parseWorkItem: 形の検査', () => {
    expect(parseWorkItem({ id: 'x', kind: 'delete', payload: {} })).toBeUndefined();
    expect(parseWorkItem({ id: 'x', kind: 'notify' })).toBeUndefined();
    expect(parseWorkItem(valid)).toEqual(valid);
  });
});

describe('Blob・Service Bus・Cosmos DB', () => {
  it('Blob: triggerMetadata.name と内容を渡す', async () => {
    const { d, calls } = deps();
    await createTriggerHandlers(d).uploadedBlob(Buffer.from('hello'), ctx({ name: 'a/b.txt' }).c);
    expect(calls).toEqual([{ fn: 'blob', args: ['a/b.txt', 'hello'] }]);
    await expect(createTriggerHandlers(d).uploadedBlob(Buffer.from('x'), ctx().c)).rejects.toThrow(/name/);
  });
  it('Service Bus: messageId を冪等キーとして渡す。不正な本文は破棄（再配信させない）', async () => {
    const { d, calls } = deps();
    const h = createTriggerHandlers(d);
    const { c, logs } = ctx({ messageId: 'm-1', deliveryCount: 2 });
    await h.orderEvent({ orderId: 'o-1' }, c);
    expect(calls).toEqual([{ fn: 'order', args: [{ orderId: 'o-1' }, 'm-1'] }]);
    expect(logs.some((l) => String(l.args[0]).includes('再配信 2 回目'))).toBe(true);
    await h.orderEvent({ nope: true }, ctx({ messageId: 'm-2' }).c);
    expect(calls).toHaveLength(1);
  });
  it('Cosmos DB: 変更のバッチを渡す', async () => {
    const { d, calls } = deps();
    await createTriggerHandlers(d).orderChanges([{ id: '1', tenantId: 't', status: 'paid' }, { id: '2', tenantId: 't', status: 'open' }], ctx().c);
    expect(calls).toEqual([{ fn: 'changes', args: [2] }]);
  });
});
