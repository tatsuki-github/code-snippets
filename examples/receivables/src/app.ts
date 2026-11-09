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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'receivables', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const claimId = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const asOfOf = (c: Ctx) => { const x = c.url.searchParams.get('asOf') ?? undefined; if (x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new HttpError(422, 'asOf は YYYY-MM-DD で指定してください', 'invalid'); return x; };
  R.post('/api/customers', async (c) => json(svc.addCustomer(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).name), { status: 201 }));
  R.post('/api/claims', async (c) => json(svc.addClaim(actor(c), parseOrThrow(v.object({ customerId: v.number({ int: true, min: 1 }), amount: v.number({ int: true, min: 1, max: 10_000_000_000 }), dueOn: v.date() }), await readJson(c.req))), { status: 201 }));
  R.get('/api/claims/:id', (c) => json(svc.get(claimId(c))));
  R.post('/api/claims/:id/payments', async (c) => json(svc.pay(actor(c), claimId(c), parseOrThrow(v.object({ amount: v.number({ int: true, min: 1, max: 10_000_000_000 }), paidOn: v.date() }), await readJson(c.req)))));
  R.post('/api/claims/:id/events', async (c) => json(svc.record(actor(c), claimId(c), parseOrThrow(v.object({ kind: v.enum(['demand', 'suit', 'suit_ended', 'judgment']), on: v.date() }), await readJson(c.req)))));
  R.post('/api/claims/:id/write-off', async (c) => json(svc.writeOff(actor(c), claimId(c), parseOrThrow(v.object({ reason: v.string({ min: 1, max: 200 }) }), await readJson(c.req)).reason)));
  R.get('/api/reports/aging', (c) => json(svc.aging(asOfOf(c))));
  R.get('/api/reports/aging.csv', (c) => new Response(svc.agingCsv(asOfOf(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.get('/api/reports/limitation-watch', (c) => json(svc.watch(Number(c.url.searchParams.get('days') ?? 180) || 180, asOfOf(c))));
  return { app, users, svc };
}
