import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
void parseOrThrow; void v;
import { createService, AppError, type Actor } from './service';

import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; piiKey: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'foreign-staff', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now, piiKey: cfg.piiKey });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: 6000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (c.url.pathname === '/api/auth/login') return next();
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
      if (e instanceof AppError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), put: (p: string, f: H) => app.put(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  const wid = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const period = v.object({ from: v.date(), to: v.date() });
  R.post('/api/workers', async (c) => json(svc.add(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), status: v.enum(['tokutei1', 'other']), periodStart: v.date(), validUntil: v.date(), cardNo: v.string({ pattern: /^[A-Za-z0-9\- 　]{6,20}$/ }), pastPeriods: v.array(period, { max: 20 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.get('/api/workers/:id', (c) => json(svc.get(actor(c), wid(c), c.url.searchParams.get('reveal') === '1')));
  R.post('/api/workers/:id/applications', async (c) => json(svc.apply(actor(c), wid(c), parseOrThrow(v.object({ appliedOn: v.date() }), await readJson(c.req)).appliedOn), { status: 201 }));
  R.post('/api/workers/:id/decision', async (c) => json(svc.decide(actor(c), wid(c), parseOrThrow(v.object({ decidedOn: v.date(), approved: v.boolean(), newValidUntil: v.date().optional() }), await readJson(c.req)))));
  R.get('/api/workers/:id/eligibility', (c) => json(svc.eligibility(wid(c), c.url.searchParams.get('on') ?? undefined)));
  R.post('/api/workers/:id/shifts', async (c) => json(svc.assignShift(actor(c), wid(c), parseOrThrow(v.object({ date: v.date() }), await readJson(c.req)).date), { status: 201 }));
  R.get('/api/alerts', (c) => json(svc.alerts(c.url.searchParams.get('asOf') ?? undefined, Number(c.url.searchParams.get('warnDays') ?? 30) || 30)));
  R.get('/api/alerts.csv', (c) => new Response(svc.alertsCsv(c.url.searchParams.get('asOf') ?? undefined), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  return { app, users, svc };
}
