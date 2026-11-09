import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
void parseOrThrow; void v;
import { createService, AppError, type Actor } from './service';

import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'carbon-ledger', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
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

  const q = (c: Ctx, k: string) => c.url.searchParams.get(k) ?? undefined;
  const num = (c: Ctx, k = 'id') => { const n = Number(c.params[k]); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  /** クエリの日付(YYYY-MM-DD)。形式だけでなく実在の日付かも確かめる(2026-13-01 や 2026-02-30 は 422) */
  const dateQ = (c: Ctx, k: string) => { const d = q(c, k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new HttpError(422, `${k} は YYYY-MM-DD の実在の日付で指定してください`, 'invalid'); return d; };
  void q; void num; void uuid; void dateQ;

  const year = (c: Ctx) => { const y = Number(c.params.year); if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new HttpError(422, 'year が不正です', 'invalid'); return y; };
  const period = v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ });
  R.post('/api/sites', async (c) => json(svc.addSite(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).name), { status: 201 }));
  R.post('/api/factors', async (c) => json(svc.addFactor(actor(c), parseOrThrow(v.object({ code: v.string({ min: 1, max: 40, pattern: /^[a-z0-9_]+$/ }), unit: v.string({ min: 1, max: 10 }), validFrom: period, source: v.string({ min: 1, max: 200 }), kgPerUnit: v.number({ min: 0, max: 1_000_000 }).optional(), heatGJPerUnit: v.number({ min: 0, max: 1000 }).optional(), carbonTPerGJ: v.number({ min: 0, max: 1 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/activities', async (c) => json(svc.addActivity(actor(c), parseOrThrow(v.object({ siteId: v.number({ int: true, min: 1 }), period, scope: v.number({ int: true, min: 1, max: 3 }), category: v.string({ max: 60 }).optional(), code: v.string({ min: 1, max: 40 }), amount: v.number({ min: 0, max: 1e12 }), unit: v.string({ min: 1, max: 10 }), certificateKwh: v.number({ min: 0, max: 1e12 }).optional(), evidence: v.string({ max: 200 }).optional() }), await readJson(c.req)) as never), { status: 201 }));
  R.post('/api/years/:year/lock', (c) => json(svc.lockYear(actor(c), year(c)), { status: 201 }));
  R.put('/api/years/:year/metrics', async (c) => json(svc.setMetrics(actor(c), year(c), parseOrThrow(v.object({ revenueYen: v.number({ int: true, min: 0, max: 1e15 }).optional(), floorAreaM2: v.number({ min: 0, max: 1e9 }).optional() }), await readJson(c.req)))));
  R.put('/api/target', async (c) => json(svc.setTarget(actor(c), parseOrThrow(v.object({ baseYear: v.number({ int: true, min: 2000, max: 2100 }), baseKg: v.number({ min: 1, max: 1e12 }), targetYear: v.number({ int: true, min: 2000, max: 2100 }), reductionPct: v.number({ min: 1, max: 100 }) }), await readJson(c.req)))));
  R.get('/api/reports/:year', (c) => json(svc.report(year(c))));
  R.get('/api/reports/:year/csv', (c) => new Response(svc.reportCsv(year(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));

  return { app, users, svc };
}
