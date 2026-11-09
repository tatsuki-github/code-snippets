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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'shuro-wage', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const mid = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const monthOf = (c: Ctx) => { const x = c.params.month!; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(x)) throw new HttpError(422, '月は YYYY-MM で指定してください', 'invalid'); return x; };
  R.post('/api/members', async (c) => json(svc.addMember(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).name), { status: 201 }));
  R.put('/api/members/:id/attendance', async (c) => json(svc.attend(actor(c), mid(c), parseOrThrow(v.object({ date: v.date(), minutes: v.number({ int: true, min: 0, max: 720 }) }), await readJson(c.req)))));
  R.post('/api/entries', async (c) => json(svc.addEntry(actor(c), parseOrThrow(v.object({ month: v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ }), kind: v.enum(['income', 'expense']), amount: v.number({ int: true, min: 1, max: 1_000_000_000 }), memo: v.string({ max: 200 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/months/:month/close', (c) => json(svc.close(actor(c), monthOf(c)), { status: 201 }));
  R.get('/api/months/:month', (c) => json(svc.get(monthOf(c))));
  R.get('/api/months/:month/payments.csv', (c) => new Response(svc.paymentsCsv(monthOf(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.get('/api/reports/average-wage', (c) => { const y = Number(c.url.searchParams.get('fiscalYear')); if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new HttpError(422, 'fiscalYear を指定してください', 'invalid'); return json(svc.averageWage(y)); });
  return { app, users, svc };
}
