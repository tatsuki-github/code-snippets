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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'pii-vault', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const q = (c: Ctx, k: string) => c.url.searchParams.get(k) ?? undefined;
  const num = (c: Ctx, k = 'id') => { const n = Number(c.params[k]); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  /** クエリの日付(YYYY-MM-DD)。形式だけでなく実在の日付かも確かめる(2026-13-01 や 2026-02-30 は 422) */
  const dateQ = (c: Ctx, k: string) => { const d = q(c, k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new HttpError(422, `${k} は YYYY-MM-DD の実在の日付で指定してください`, 'invalid'); return d; };
  void q; void num; void uuid; void dateQ;

  const date = v.date();
  const purposeOf = (c: Ctx) => (q(c, 'reveal') === '1' ? { purpose: q(c, 'purpose') ?? '' } : undefined);
  R.post('/api/customers', async (c) => json(svc.addCustomer(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), email: v.string({ email: true, max: 200 }), phone: v.string({ min: 1, max: 30 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/customers/:id', (c) => json(svc.getCustomer(actor(c), num(c), purposeOf(c))));
  R.post('/api/customers/:id/close', (c) => json(svc.closeCustomer(actor(c), num(c))));
  R.put('/api/customers/:id/legal-hold', async (c) => json(svc.setLegalHold(actor(c), num(c), parseOrThrow(v.object({ hold: v.boolean() }), await readJson(c.req)).hold)));
  R.post('/api/customers/:id/transactions', async (c) => json(svc.addTransaction(actor(c), num(c), parseOrThrow(v.object({ amount: v.number({ int: true, min: 0, max: 100_000_000 }), createdAt: date.optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/customers/:id/tickets', async (c) => json(svc.addTicket(actor(c), num(c), parseOrThrow(v.object({ body: v.string({ min: 1, max: 5000 }) }), await readJson(c.req)).body), { status: 201 }));
  R.post('/api/tickets/:id/close', (c) => json(svc.closeTicket(actor(c), num(c))));
  R.get('/api/tickets/:id', (c) => json(svc.getTicket(actor(c), num(c), purposeOf(c))));
  R.get('/api/customers/:id/access-log', (c) => json(svc.accessLog(actor(c), num(c))));
  R.post('/api/requests', async (c) => json(svc.receiveRequest(actor(c), parseOrThrow(v.object({ customerId: v.number({ int: true, min: 1 }), type: v.enum(['access', 'erasure'] as const) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/requests', (c) => { const st = q(c, 'state'); if (st !== undefined && !['open', 'due_soon', 'overdue'].includes(st)) throw new HttpError(422, 'state が不正です', 'invalid'); return json(svc.listRequests(st as 'open' | undefined)); });
  R.post('/api/requests/:id/process', (c) => json(svc.processRequest(actor(c), num(c))));
  R.post('/api/jobs/purge', (c) => json(svc.purge(actor(c))));

  return { app, users, svc };
}
