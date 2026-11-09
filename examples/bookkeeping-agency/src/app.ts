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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'bookkeeping-agency', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const cid = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const month = (c: Ctx) => { const m = c.url.searchParams.get('month') ?? undefined; if (m && !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'invalid'); return m; };
  R.post('/api/clients', async (c) => json(svc.addClient(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).name), { status: 201 }));
  R.post('/api/clients/:id/rules', async (c) => json(svc.addRule(actor(c), cid(c), parseOrThrow(v.object({ id: v.string({ pattern: /^[A-Za-z0-9_-]{1,40}$/ }), contains: v.array(v.string({ min: 1, max: 80 }), { min: 1, max: 20 }).optional(), regex: v.string({ max: 200 }).optional(), minAmount: v.number({ int: true, min: 0 }).optional(), maxAmount: v.number({ int: true, min: 0 }).optional(), direction: v.enum(['out', 'in']).optional(), account: v.string({ max: 30 }), priority: v.number({ int: true, min: -100, max: 100 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/clients/:id/statements', async (c) => json(svc.importLines(actor(c), cid(c), parseOrThrow(v.object({ lines: v.array(v.object({ date: v.date(), description: v.string({ min: 1, max: 200 }), amount: v.number({ int: true, min: -1_000_000_000, max: 1_000_000_000 }), balance: v.number({ int: true }).optional() }), { min: 1, max: 5000 }) }), await readJson(c.req)).lines), { status: 201 }));
  R.get('/api/clients/:id/entries', (c) => json(svc.list(cid(c), c.url.searchParams.get('status') ?? undefined)));
  R.post('/api/entries/:id/confirm', async (c) => json(svc.confirm(actor(c), cid(c), parseOrThrow(v.object({ account: v.string({ max: 30 }).optional(), learn: v.boolean().optional() }), await readJson(c.req).catch(() => ({}))))));
  R.post('/api/entries/:id/reverse', (c) => json(svc.reverse(actor(c), cid(c))));
  R.get('/api/clients/:id/trial-balance', (c) => json(svc.trial(cid(c), month(c))));
  R.get('/api/clients/:id/trial-balance.csv', (c) => new Response(svc.trialCsv(cid(c), month(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/clients/:id/close', async (c) => json(svc.close(actor(c), cid(c), parseOrThrow(v.object({ month: v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ }) }), await readJson(c.req)).month)));
  return { app, users, svc };
}
