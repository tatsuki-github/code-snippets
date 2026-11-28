// 承認フローと監視の登録・開始の例。
import * as df from 'durable-functions';
import { app, type HttpRequest, type InvocationContext } from '@azure/functions';
import { ORCHESTRATORS, registerHumanInteractionFunctions, type ApprovalInput, type MonitorInput } from './azureDurableHumanInteraction';

registerHumanInteractionFunctions({
  // メールや Teams に「承認 / 却下」ボタンを送る。ボタンの先は POST /api/approvals/{instanceId}
  requestApproval: async (i) => { console.log('承認依頼を送信', i); return null; },
  escalate: async (i) => { console.log('上長へエスカレーション', i); return null; },
  applyDecision: async (i) => { console.log('決定を反映', i); return null; },
  checkJob: async (jobId) => ({ state: Math.random() < 0.2 ? 'succeeded' : 'running', detail: String(jobId) }), // ← アクティビティでは乱数・I/O 可
  notify: async (i) => { console.log('ジョブ終了', i); return null; },
});

// 経費申請が作られたら承認フローを開始（instanceId を申請 ID から決めて二重起動を防ぐ）
app.http('submitExpense', {
  route: 'expenses/{id}/submit', methods: ['POST'], authLevel: 'function', extraInputs: [df.input.durableClient()],
  handler: async (req: HttpRequest, ctx: InvocationContext) => {
    const client = df.getClient(ctx);
    const input: ApprovalInput = { requestId: req.params.id!, requester: 'alice@example.com', approver: 'bob@example.com', manager: 'carol@example.com', timeoutHours: 48 };
    const instanceId = await client.startNew(ORCHESTRATORS.approval, { instanceId: `approval-${input.requestId}`, input });
    return client.createCheckStatusResponse(req, instanceId);
  },
});

// バッチ ジョブの監視を開始（6 時間で諦める）
app.http('watchJob', {
  route: 'jobs/{jobId}/watch', methods: ['POST'], authLevel: 'function', extraInputs: [df.input.durableClient()],
  handler: async (req: HttpRequest, ctx: InvocationContext) => {
    const client = df.getClient(ctx);
    const input: MonitorInput = { jobId: req.params.jobId!, pollSeconds: 120, expiresAt: new Date(Date.now() + 6 * 3600_000).toISOString() }; // ← ここ（クライアント側）なら new Date() でよい
    const instanceId = await client.startNew(ORCHESTRATORS.monitor, { instanceId: `monitor-${input.jobId}`, input });
    return client.createCheckStatusResponse(req, instanceId);
  },
});
