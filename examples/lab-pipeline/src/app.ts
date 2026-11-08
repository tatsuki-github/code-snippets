import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createService, LabError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; cipherKey: string; indexSecret: string; accessTtlSec?: number; now?: () => Date; leaseMs?: number; log?: (l: Record<string, unknown>) => void };

const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'tech', 'reviewer', 'worker'] as const) });
const pipelineBody = v.object({
  name: v.string({ min: 1, max: 80 }),
  steps: v.array(v.object({ id: v.string({ pattern: /^[a-z][a-z0-9_]{0,39}$/ }), needs: v.array(v.string({ max: 40 }), { max: 20 }), retries: v.number({ int: true, min: 0, max: 5 }).optional() }), { min: 1, max: 100 }),
  params: v.record(v.unknown()),
});
const worker = v.string({ pattern: /^[A-Za-z0-9_.-]{1,60}$/ });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'lab-pipeline', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(db, { now, cipherKey: cfg.cipherKey, indexSecret: cfg.indexSecret, leaseMs: cfg.leaseMs });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(1_000_000));
  app.use(rateLimit({ limit: 3000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; role: Role };
      c.state.actor = { userId: Number(u.id), role: u.role } satisfies Actor;
      return next();
    });
  });
  auth.register(app, '/api/auth');

  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try { return await fn(c); } catch (e) {
      if (e instanceof LabError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409, duplicate_run: 409, lease_lost: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(userBody, await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  R.post('/api/pipelines', async (c) => json(svc.createPipeline(actor(c), parseOrThrow(pipelineBody, await readJson(c.req)) as never), { status: 201 }));
  R.post('/api/plates', async (c) => json(svc.createPlate(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), format: v.oneOf([96, 384] as const) }), await readJson(c.req))), { status: 201 }));

  R.post('/api/samples', async (c) => json(svc.receiveSample(actor(c), parseOrThrow(v.object({ subject: v.string({ min: 1, max: 100 }), kind: v.enum(['blood', 'saliva', 'tissue'] as const) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/samples', (c) => json({ samples: svc.findBySubject(actor(c), parseOrThrow(v.object({ subject: v.string({ min: 1, max: 100 }) }), queryObject(c.url)).subject) }));
  R.get('/api/samples/:id', (c) => json({ sample: svc.getSample(actor(c), c.params.id!) }));
  R.post('/api/samples/:id/place', async (c) => json({ sample: svc.placeSample(actor(c), c.params.id!, parseOrThrow(v.object({ plateId: v.string({ max: 40 }), well: v.string({ max: 10 }) }), await readJson(c.req))) }));
  R.post('/api/samples/:id/dispose', async (c) => json(svc.dispose(actor(c), c.params.id!, parseOrThrow(v.object({ reason: v.string({ min: 1, max: 300 }) }), await readJson(c.req)).reason)));
  R.get('/api/samples/:id/custody', (c) => json({ history: svc.custody(actor(c), c.params.id!) }));
  R.get('/api/samples/:id/result', (c) => json({ result: svc.latestResult(actor(c), c.params.id!) }));

  R.post('/api/runs', async (c) => json(svc.createRun(actor(c), parseOrThrow(v.object({ pipelineId: v.string({ max: 40 }), plateId: v.string({ max: 40 }), referenceGenome: v.string({ pattern: /^[A-Za-z0-9._-]{1,40}$/ }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/runs/:id', (c) => json({ run: svc.getRun(actor(c), uuid(c)) }));
  R.post('/api/runs/:id/approve', (c) => json({ run: svc.approve(actor(c), uuid(c)) }));

  // 解析ワーカー用(サービスアカウント)
  R.post('/api/worker/claim', async (c) => json({ task: svc.claim(actor(c), parseOrThrow(v.object({ worker }), await readJson(c.req)).worker) }));
  R.post('/api/worker/heartbeat', async (c) => { const b = parseOrThrow(v.object({ worker, runId: v.string({ max: 40 }), stepId: v.string({ max: 40 }) }), await readJson(c.req)); return json(svc.heartbeat(actor(c), b.worker, b.runId, b.stepId)); });
  R.post('/api/worker/complete', async (c) => {
    const b = parseOrThrow(v.object({
      worker, runId: v.string({ max: 40 }), stepId: v.string({ max: 40 }), outcome: v.enum(['succeeded', 'failed'] as const), error: v.string({ max: 1000 }).optional(), qc: v.boolean().optional(), metrics: v.record(v.unknown()).optional(),
      results: v.array(v.object({ sampleId: v.string({ max: 20 }), summary: v.record(v.unknown()) }), { max: 384 }).optional(),
    }), await readJson(c.req));
    return json(svc.complete(actor(c), b.worker, b.runId, b.stepId, { ...b, error: b.error ?? 'failed' } as never));
  });
  R.post('/api/admin/reap', (c) => json({ reaped: svc.reap(actor(c)) }));
  return { app, users, svc };
}
