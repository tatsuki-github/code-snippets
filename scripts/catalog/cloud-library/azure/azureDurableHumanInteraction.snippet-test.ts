import { HttpRequest, InvocationContext } from '@azure/functions';
import type { DurableClient, OrchestrationContext } from 'durable-functions';
import { describe, expect, it } from 'vitest';
import { ACTIVITIES, APPROVAL_EVENT, approvalOrchestrator, jobMonitorOrchestrator, parseDecision, raiseApprovalHandler } from './azureDurableHumanInteraction';

type T = { kind: string; name?: string; input?: unknown; fireAt?: Date; isCompleted: boolean; isFaulted: boolean; result?: unknown; isCanceled?: boolean; cancel?: () => void; tasks?: T[] };

/**
 * 偽の context でオーケストレーターを動かす。Task.any は scenario.any() が勝者（'event' | 'timer'）を決める。
 * イベントの結果は scenario.event()、アクティビティの結果は scenario.activity() が返す。
 */
function run<R>(orch: (c: OrchestrationContext) => Generator<unknown, R, unknown>, input: unknown, scenario: { any?: () => 'event' | 'timer'; event?: () => unknown; activity?: (name: string, input: unknown) => unknown }) {
  const log: T[] = [];
  const timers: T[] = [];
  const statuses: unknown[] = [];
  let continued: unknown;
  const now = new Date('2026-11-28T00:00:00Z');
  const mk = (t: Partial<T>): T => ({ isCompleted: false, isFaulted: false, ...t }) as T;
  const ctx = {
    log: () => {},
    df: {
      instanceId: 'approval-r1', isReplaying: false, currentUtcDateTime: now,
      getInput: () => input,
      callActivity: (name: string, i: unknown) => mk({ kind: 'activity', name, input: i }),
      createTimer: (fireAt: Date) => { const t = mk({ kind: 'timer', fireAt, isCanceled: false }); t.cancel = () => { t.isCanceled = true; }; timers.push(t); return t; },
      waitForExternalEvent: (name: string) => mk({ kind: 'event', name }),
      setCustomStatus: (s: unknown) => statuses.push(s),
      continueAsNew: (i: unknown) => { continued = i; },
      Task: { any: (tasks: T[]) => mk({ kind: 'any', tasks }) },
    },
  } as unknown as OrchestrationContext;
  const gen = orch(ctx);
  let step = gen.next();
  while (!step.done) {
    const t = step.value as T;
    log.push(t);
    let value: unknown;
    if (t.kind === 'activity') value = scenario.activity?.(t.name!, t.input) ?? null;
    else if (t.kind === 'timer') value = undefined;
    else if (t.kind === 'any') {
      const winnerKind = scenario.any!();
      const winner = t.tasks!.find((x) => x.kind === winnerKind)!;
      winner.isCompleted = true;
      if (winnerKind === 'event') winner.result = scenario.event!();
      value = winner;
    }
    step = gen.next(value);
  }
  return { result: step.value, log, timers, statuses, continued };
}
const input = { requestId: 'r1', requester: 'alice@example.com', approver: 'bob@example.com', manager: 'carol@example.com', timeoutHours: 24 };
const activityNames = (log: T[]) => log.filter((t) => t.kind === 'activity').map((t) => t.name);

describe('approvalOrchestrator', () => {
  it('期限内に承認されたらタイマーを cancel して反映する', () => {
    const r = run(approvalOrchestrator, input, { any: () => 'event', event: () => ({ approved: true, by: 'bob@example.com' }) });
    expect(r.result).toEqual({ status: 'approved', decision: { approved: true, by: 'bob@example.com' }, escalated: false });
    expect(r.timers).toHaveLength(1);
    expect(r.timers[0]!.isCanceled).toBe(true);
    expect(r.timers[0]!.fireAt!.toISOString()).toBe('2026-11-29T00:00:00.000Z'); // currentUtcDateTime + 24h
    expect(activityNames(r.log)).toEqual([ACTIVITIES.requestApproval, ACTIVITIES.applyDecision]);
    expect(r.log.find((t) => t.kind === 'any')!.tasks!.map((t) => t.kind === 'event' ? `${t.kind}:${t.name}` : t.kind)).toEqual([`event:${APPROVAL_EVENT}`, 'timer']);
  });
  it('期限切れならエスカレーションし、上長の却下を受け付ける', () => {
    const winners: ('event' | 'timer')[] = ['timer', 'event'];
    const r = run(approvalOrchestrator, input, { any: () => winners.shift()!, event: () => ({ approved: false, by: 'carol@example.com', comment: '予算超過' }) });
    expect(r.result).toMatchObject({ status: 'rejected', escalated: true });
    expect(activityNames(r.log)).toEqual([ACTIVITIES.requestApproval, ACTIVITIES.escalate, ACTIVITIES.applyDecision]);
    expect(r.timers.map((t) => t.isCanceled)).toEqual([false, true]);
    expect(r.statuses).toContainEqual({ stage: 'escalated', approver: 'carol@example.com' });
  });
  it('2 回とも期限切れなら expired', () => {
    const r = run(approvalOrchestrator, input, { any: () => 'timer' });
    expect(r.result).toEqual({ status: 'expired', escalated: true });
    expect(r.statuses.at(-1)).toEqual({ stage: 'expired' });
  });
});

describe('jobMonitorOrchestrator', () => {
  const base = { jobId: 'j1', expiresAt: '2026-11-29T00:00:00Z', pollSeconds: 10 };
  it('実行中ならタイマー（間隔は 60 秒以上に丸める）で待って continueAsNew', () => {
    const r = run(jobMonitorOrchestrator, base, { activity: (n) => (n === ACTIVITIES.checkJob ? { state: 'running' } : null) });
    expect(r.timers[0]!.fireAt!.toISOString()).toBe('2026-11-28T00:01:00.000Z');
    expect(r.continued).toEqual({ ...base, attempt: 1 });
    expect(r.result).toBeUndefined();
  });
  it('完了したら通知して終わる。期限を過ぎていれば timeout', () => {
    const done = run(jobMonitorOrchestrator, { ...base, attempt: 4 }, { activity: (n) => (n === ACTIVITIES.checkJob ? { state: 'succeeded' } : null) });
    expect(done.result).toEqual({ state: 'succeeded' });
    expect(done.continued).toBeUndefined();
    expect(activityNames(done.log)).toEqual([ACTIVITIES.checkJob, ACTIVITIES.notify]);
    const late = run(jobMonitorOrchestrator, { ...base, expiresAt: '2026-11-27T00:00:00Z' }, {});
    expect(late.result).toEqual({ state: 'timeout' });
  });
});

describe('raiseApprovalHandler', () => {
  function client(runtimeStatus?: string) {
    const raised: unknown[] = [];
    const c = {
      getStatus: async () => (runtimeStatus ? { runtimeStatus } : undefined),
      raiseEvent: async (id: string, name: string, data: unknown) => { raised.push({ id, name, data }); },
    };
    return { c: c as unknown as DurableClient, raised };
  }
  const req = (id: string, body: unknown) => new HttpRequest({ method: 'POST', url: `http://localhost/api/approvals/${id}`, params: { instanceId: id }, body: { string: JSON.stringify(body) }, headers: { 'content-type': 'application/json' } });
  const ctx = () => new InvocationContext({ logHandler: () => {} });

  it('待機中のインスタンスにイベントを送る', async () => {
    const { c, raised } = client('Running');
    const res = await raiseApprovalHandler(req('approval-r1', { approved: true, by: 'bob@example.com' }), c, ctx());
    expect(res.status).toBe(202);
    expect(raised).toEqual([{ id: 'approval-r1', name: APPROVAL_EVENT, data: { approved: true, by: 'bob@example.com', comment: undefined } }]);
  });
  it('存在しない → 404、終了済み → 409、本文が不正 → 422', async () => {
    expect((await raiseApprovalHandler(req('x', { approved: true, by: 'b' }), client().c, ctx())).status).toBe(404);
    const done = client('Completed');
    expect((await raiseApprovalHandler(req('x', { approved: true, by: 'b' }), done.c, ctx())).status).toBe(409);
    expect(done.raised).toHaveLength(0);
    expect((await raiseApprovalHandler(req('x', { approved: 'yes' }), client('Running').c, ctx())).status).toBe(422);
    expect((await raiseApprovalHandler(req('a b', { approved: true, by: 'b' }), client('Running').c, ctx())).status).toBe(400);
  });
  it('parseDecision', () => {
    expect(parseDecision({ approved: false, by: ' x ', comment: 'c' })).toEqual({ approved: false, by: 'x', comment: 'c' });
    expect(parseDecision({ approved: true, by: '' })).toBeUndefined();
    expect(parseDecision(null)).toBeUndefined();
  });
});
