/**
 * Durable Functions（durable-functions 3.x）の「人の操作を待つ」パターンと「監視」パターン。
 * - 承認待ち: waitForExternalEvent と createTimer を Task.any で競わせ、承認が先ならタイマーを cancel（しないと期限までインスタンスが終わらない）。
 *   期限切れならエスカレーション（上長へ通知）して、もう 1 度だけ待つ。
 * - イベント送信の HTTP: POST /api/approvals/{instanceId}（raiseEvent）。インスタンスが待機中か確かめてから送る。
 * - 監視: 状態を確認 → 未完了ならタイマーで待って continueAsNew（ループをオーケストレーター内で回すと履歴が増え続ける）。
 * 時刻は必ず context.df.currentUtcDateTime から計算する（new Date() は再生のたびに変わり、決定性が壊れる）。
 */
import * as df from 'durable-functions';
import type { DurableClient, OrchestrationContext } from 'durable-functions';
import type { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';

type Task = df.Task;

export const APPROVAL_EVENT = 'ApprovalDecision';
export const ACTIVITIES = { requestApproval: 'requestApproval', escalate: 'escalateApproval', applyDecision: 'applyDecision', checkJob: 'checkJobStatus', notify: 'notifyJobDone' } as const;
export const ORCHESTRATORS = { approval: 'approvalOrchestrator', monitor: 'jobMonitorOrchestrator' } as const;

export interface ApprovalInput { requestId: string; requester: string; approver: string; manager: string; timeoutHours?: number }
export interface ApprovalDecision { approved: boolean; by: string; comment?: string }
export type ApprovalOutcome = { status: 'approved' | 'rejected'; decision: ApprovalDecision; escalated: boolean } | { status: 'expired'; escalated: true };

export function* approvalOrchestrator(context: OrchestrationContext): Generator<Task, ApprovalOutcome, unknown> {
  const input = context.df.getInput<ApprovalInput>();
  const hours = input.timeoutHours ?? 24;
  yield context.df.callActivity(ACTIVITIES.requestApproval, { requestId: input.requestId, to: input.approver, instanceId: context.df.instanceId });
  context.df.setCustomStatus({ stage: 'waiting', approver: input.approver });

  for (const round of [1, 2] as const) {
    const deadline = new Date(context.df.currentUtcDateTime.getTime() + hours * 3600_000);
    const timer = context.df.createTimer(deadline);
    const decisionTask = context.df.waitForExternalEvent(APPROVAL_EVENT);
    const winner = yield context.df.Task.any([decisionTask, timer]);
    if (winner === decisionTask) {
      timer.cancel(); // 残ったタイマーを止める（止めないとインスタンスが期限まで終わらない）
      const decision = decisionTask.result as ApprovalDecision;
      yield context.df.callActivity(ACTIVITIES.applyDecision, { requestId: input.requestId, decision });
      context.df.setCustomStatus({ stage: 'decided', approved: decision.approved });
      return { status: decision.approved ? 'approved' : 'rejected', decision, escalated: round === 2 };
    }
    if (round === 1) {
      if (!context.df.isReplaying) context.log(`承認期限切れ。${input.manager} へエスカレーションします: ${input.requestId}`);
      yield context.df.callActivity(ACTIVITIES.escalate, { requestId: input.requestId, to: input.manager, instanceId: context.df.instanceId });
      context.df.setCustomStatus({ stage: 'escalated', approver: input.manager });
    }
  }
  context.df.setCustomStatus({ stage: 'expired' });
  return { status: 'expired', escalated: true };
}

/** 承認・却下の本文を検証する。 */
export function parseDecision(body: unknown): ApprovalDecision | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  if (typeof b.approved !== 'boolean' || typeof b.by !== 'string' || !b.by.trim()) return undefined;
  if (b.comment !== undefined && (typeof b.comment !== 'string' || b.comment.length > 1000)) return undefined;
  return { approved: b.approved, by: b.by.trim(), comment: b.comment as string | undefined };
}

/**
 * POST /api/approvals/{instanceId} … 承認者が押すボタンの先。
 * raiseEvent は対象が存在しない・終了済みでもエラーにならない（黙って捨てられる）ので、先に状態を確かめて 404 / 409 を返す。
 * 本番では承認者本人か（Entra の ID・署名付きリンク）を必ず確かめる。ここでは by を本文で受けているだけ。
 */
export async function raiseApprovalHandler(request: HttpRequest, client: DurableClient, context: InvocationContext): Promise<HttpResponseInit> {
  const instanceId = request.params.instanceId ?? '';
  if (!/^[A-Za-z0-9:_-]{1,100}$/.test(instanceId)) return { status: 400, jsonBody: { title: 'instanceId の形式が不正です' } };
  let decision: ApprovalDecision | undefined;
  try { decision = parseDecision(await request.json()); } catch { decision = undefined; }
  if (!decision) return { status: 422, jsonBody: { title: '{ approved: boolean, by: string, comment?: string } を送ってください' } };
  const status = await client.getStatus(instanceId).catch(() => undefined);
  if (!status) return { status: 404, jsonBody: { title: '承認依頼が見つかりません' } };
  if (status.runtimeStatus !== df.OrchestrationRuntimeStatus.Running) return { status: 409, jsonBody: { title: 'この承認依頼はすでに終了しています', runtimeStatus: status.runtimeStatus } };
  await client.raiseEvent(instanceId, APPROVAL_EVENT, decision);
  context.log(`承認イベントを送りました: ${instanceId} approved=${decision.approved}`);
  return { status: 202, jsonBody: { instanceId, accepted: true } };
}

export interface MonitorInput { jobId: string; pollSeconds?: number; expiresAt: string; attempt?: number }
export interface JobStatus { state: 'running' | 'succeeded' | 'failed'; detail?: string }

/**
 * 監視パターン: 外部ジョブの完了を一定間隔で確認する。1 回ごとに continueAsNew で履歴を捨てて、入力（試行回数など）だけを引き継ぐ。
 * 期限（expiresAt）を過ぎたら諦める。間隔は 1 分〜1 時間（短すぎるとストレージの要求とコストが増える）。
 */
export function* jobMonitorOrchestrator(context: OrchestrationContext): Generator<Task, JobStatus | { state: 'timeout' } | undefined, unknown> {
  const input = context.df.getInput<MonitorInput>();
  const now = context.df.currentUtcDateTime;
  if (now.getTime() >= Date.parse(input.expiresAt)) {
    yield context.df.callActivity(ACTIVITIES.notify, { jobId: input.jobId, state: 'timeout' });
    return { state: 'timeout' };
  }
  const status = (yield context.df.callActivity(ACTIVITIES.checkJob, input.jobId)) as JobStatus;
  if (status.state !== 'running') {
    yield context.df.callActivity(ACTIVITIES.notify, { jobId: input.jobId, ...status });
    return status;
  }
  const poll = Math.min(Math.max(input.pollSeconds ?? 300, 60), 3600);
  context.df.setCustomStatus({ attempt: (input.attempt ?? 0) + 1, lastState: status.state });
  yield context.df.createTimer(new Date(now.getTime() + poll * 1000));
  context.df.continueAsNew({ ...input, attempt: (input.attempt ?? 0) + 1 } satisfies MonitorInput);
  return undefined;
}

export type ActivityImpl = (input: unknown, context: InvocationContext) => Promise<unknown>;

/** 登録。開始はアプリ側から client.startNew(ORCHESTRATORS.approval, { instanceId: `approval-${requestId}`, input })。 */
export function registerHumanInteractionFunctions(activities: Record<keyof typeof ACTIVITIES, ActivityImpl>): void {
  df.app.orchestration(ORCHESTRATORS.approval, approvalOrchestrator);
  df.app.orchestration(ORCHESTRATORS.monitor, jobMonitorOrchestrator);
  for (const [key, name] of Object.entries(ACTIVITIES) as [keyof typeof ACTIVITIES, string][]) df.app.activity(name, { handler: activities[key] });
  df.app.client.http('raiseApproval', { route: 'approvals/{instanceId}', methods: ['POST'], authLevel: 'function', handler: raiseApprovalHandler });
}
