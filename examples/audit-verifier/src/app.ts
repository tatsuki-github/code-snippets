import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, readJsonOptional, type Ctx } from './lib/httpApp';
import { accessLog, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { createAuthorizer, type RoleMap } from './lib/rbac';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { stringifyCsv } from './lib/csv';
import { userStore, principalOf } from './repos';
import { createService, type Principal } from './service';
import type { RawCase } from './normalize';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; signingKey: string; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number } };

/** 権限は resource:action。ロールは 1 人 1 つ。authority（権限者）は例外承認だけ、reviewer はレビュー承認だけ、といった最小権限にする。 */
const ROLES: RoleMap = {
  reader: { permissions: ['case:read', 'run:read', 'report:read'] },
  staff: { inherits: ['reader'], permissions: ['case:create', 'input:write', 'review:create', 'review:answer', 'run:create', 'run:freeze', 'run:rerun', 'submission:create'] },
  reviewer: { inherits: ['reader'], permissions: ['review:approve'] },
  authority: { inherits: ['reader'], permissions: ['exception:create', 'exception:revoke'] },
  qc: { inherits: ['reader'], permissions: ['audit:read', 'run:rerun', 'run:freeze'] },
  admin: { inherits: ['reader'], permissions: ['package:register', 'reference:register', 'audit:read'] },
};

const rawSchemaCheck = (raw: unknown): RawCase => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new HttpError(422, 'raw はオブジェクトで指定してください', 'validation_error');
  const lenders = (raw as { lenders?: unknown }).lenders;
  if (lenders !== undefined && (!Array.isArray(lenders) || lenders.length > 5000)) throw new HttpError(422, 'lenders は 5000 件までの配列で指定してください', 'validation_error');
  return raw as RawCase;
};
const isoDate = v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ });
const id64 = v.string({ pattern: /^[A-Za-z0-9._-]{1,64}$/ });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const svc = createService({ db, signingKey: cfg.signingKey, now });
  const authz = createAuthorizer(ROLES);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'audit-verifier', allowRegistration: false, now: () => now().getTime() });

  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true, csp: "default-src 'none'; frame-ancestors 'none'" }));
  app.use(cors({ origins: [] }));
  app.use(async (c, next) => { // ルール定義・取込データは大きくなりうるが、無制限にはしない
    const big = /\/(packages|input|cases|reference-tables)/.test(c.url.pathname) && c.req.method !== 'GET';
    if (Number(c.req.headers.get('content-length') ?? 0) > (big ? 5_000_000 : 200_000)) throw new HttpError(413, 'リクエストが大きすぎます', 'payload_too_large');
    return next();
  });
  app.use(rateLimit({ limit: cfg.rate?.global ?? 600, windowMs: 60_000 }));
  app.use(async (c, next) => (c.url.pathname.startsWith('/api/') && c.url.pathname !== '/api/auth/login' ? auth.authenticate()(c, next) : next()));
  app.get('/healthz', () => { db.prepare('SELECT 1').get(); return json({ status: 'ok' }); });
  auth.register(app, '/api/auth');

  // 認証後、テナントと資格を DB から引き、必要な権限を確認する
  const as = (perm: string, c: Ctx): Principal => {
    const u = c.state.user as { id: string; email: string; role: string };
    const p = principalOf(db, u);
    if (!p) throw new HttpError(403, 'テナントに所属していません', 'no_tenant');
    if (!authz.can([p.role], perm)) throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    return p;
  };
  const num = (c: Ctx, name: string): number => { const n = Number(c.params[name]); if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const body = async <T>(c: Ctx, schema: Parameters<typeof parseOrThrow<T>>[0]): Promise<T> => parseOrThrow(schema, await readJson(c.req, 5_000_000));

  app.get('/api/me', (c) => { const p = as('case:read', c); return json({ id: p.userId, email: p.email, role: p.role, tenantId: p.tenantId, qualified: p.qualified }); });

  // ---- 管理: 参照表・ルールパッケージ
  app.post('/api/reference-tables/:kind', async (c) => {
    const p = as('reference:register', c);
    const kind = c.params.kind;
    if (kind !== 'lender_master' && kind !== 'procedure_sets') throw new HttpError(404, '見つかりません', 'not_found');
    const raw = (await readJson(c.req, 5_000_000)) as { version?: unknown; body?: unknown };
    const version = parseOrThrow(v.string({ pattern: /^[A-Za-z0-9._-]{1,40}$/ }), raw.version);
    return json(svc.registerReference(p, kind, version, raw.body), { status: 201 });
  });
  app.post('/api/packages', async (c) => json(svc.registerPackage(as('package:register', c), await readJson(c.req, 5_000_000)), { status: 201 }));
  app.get('/api/packages', (c) => json({ items: svc.listPackages(as('case:read', c)) }));

  // ---- 案件・入力
  app.post('/api/cases', async (c) => {
    const p = as('case:create', c);
    const raw = (await readJson(c.req, 5_000_000)) as Record<string, unknown>;
    const o = parseOrThrow(v.object({ caseId: id64, title: v.string({ max: 200 }), gateMode: v.enum(['Soft', 'Hard'] as const).default('Hard'), packageId: v.string({ max: 64 }), lenderMasterVersion: v.string({ max: 40 }), procedureSetsVersion: v.string({ max: 40 }) }), raw);
    return json(svc.createCase(p, { ...o, raw: rawSchemaCheck(raw.raw) }), { status: 201 });
  });
  app.get('/api/cases/:id', (c) => { const p = as('case:read', c); const row = svc.getCase(p, c.params.id as string); return json({ id: row.id, title: row.title, gateMode: row.gate_mode, packageId: row.package_id, latestRunId: svc.latestRunId(p, row.id) }); });
  app.put('/api/cases/:id/input', async (c) => {
    const p = as('input:write', c);
    const q = queryObject(c.url);
    const raw = rawSchemaCheck(((await readJson(c.req, 5_000_000)) as { raw?: unknown }).raw);
    return json(svc.replaceInput(p, c.params.id as string, raw, q.dryRun === '1' || q.dryRun === 'true'));
  });

  // ---- レビュー
  app.post('/api/cases/:id/reviews', async (c) => {
    const p = as('review:create', c);
    const o = await body(c, v.object({ id: id64, itemId: id64, dueDate: isoDate, question: v.string({ max: 2000 }) }));
    return json(svc.createReview(p, c.params.id as string, o), { status: 201 });
  });
  app.post('/api/cases/:id/reviews/:rid/answer', async (c) => json(svc.answerReview(as('review:answer', c), c.params.id as string, c.params.rid as string, (await body(c, v.object({ answer: v.string({ max: 5000 }) }))).answer)));
  app.post('/api/cases/:id/reviews/:rid/approve', (c) => json(svc.approveReview(as('review:approve', c), c.params.id as string, c.params.rid as string)));

  // ---- 実行・凍結・再実行
  app.post('/api/cases/:id/runs', (c) => json(svc.run(as('run:create', c), c.params.id as string), { status: 201 }));
  app.get('/api/runs/:id', (c) => { const q = queryObject(c.url); return json(svc.getRun(as('run:read', c), num(c, 'id'), { outcome: q.outcome, ruleId: q.ruleId, scopeId: q.scopeId })); });
  app.post('/api/runs/:id/freeze', (c) => json(svc.freeze(as('run:freeze', c), num(c, 'id')), { status: 201 }));
  app.post('/api/runs/:id/rerun', async (c) => {
    const p = as('run:rerun', c);
    const o = parseOrThrow(v.object({ packageVersion: v.string({ max: 20 }).optional() }), (await readJsonOptional(c.req)) ?? {});
    return json(svc.rerun(p, num(c, 'id'), o));
  });

  // ---- ゲート・例外・提出
  app.get('/api/runs/:id/gate', (c) => json(svc.gate(as('run:read', c), num(c, 'id'))));
  app.post('/api/runs/:id/exceptions', async (c) => {
    const p = as('exception:create', c);
    const o = await body(c, v.object({ reason: v.string({ min: 5, max: 2000 }), expiresAt: v.string({ max: 40 }) }));
    return json(svc.createException(p, num(c, 'id'), o), { status: 201 });
  });
  app.delete('/api/exceptions/:id', (c) => json(svc.revokeException(as('exception:revoke', c), num(c, 'id'))));
  app.post('/api/runs/:id/submit', async (c) => {
    const p = as('submission:create', c);
    const o = parseOrThrow(v.object({ confirm: v.boolean().optional() }), (await readJsonOptional(c.req)) ?? {});
    return json(svc.submit(p, num(c, 'id'), o), { status: 201 });
  });

  // ---- レポート・履歴
  app.get('/api/runs/:id/report', (c) => {
    const rep = svc.report(as('report:read', c), num(c, 'id'));
    if (queryObject(c.url).format !== 'csv') return json(rep);
    const rows = [['ルールID', '対象', '重要度', '個別結果', '理由コード', 'メッセージ', '未確定の入力', '証拠参照', '修正案内'], ...rep.findings.filter((f) => f.outcome !== 'Pass' && f.outcome !== 'NotApplicable').map((f) => [f.ruleId, f.scopeId, f.severity, f.outcome, f.reasonCode, f.message, f.pending.join(' / '), f.evidenceRefs.join(' / '), f.remediation])];
    return new Response(stringifyCsv(rows, { bom: true, guardFormulas: true }), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="run-${rep.runId}.csv"` } });
  });
  app.get('/api/audit/events', (c) => { const q = queryObject(c.url); return json({ items: svc.eventLog(as('audit:read', c), { afterSeq: Number(q.afterSeq ?? 0) || 0, limit: Number(q.limit ?? 100) || 100 }) }); });
  app.get('/api/audit/anchor', (c) => json({ anchor: svc.anchor(as('audit:read', c)) }));
  app.get('/api/audit/verify', (c) => {
    const q = queryObject(c.url);
    const anchor = q.anchorSeq && q.anchorHash ? { seq: Number(q.anchorSeq), hash: q.anchorHash } : undefined;
    return json(svc.verifyLog(as('audit:read', c), anchor));
  });

  return { app, users, svc };
}
