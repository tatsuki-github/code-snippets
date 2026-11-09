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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'pay-recon', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const rid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  R.post('/api/ledger', async (c) => json(svc.record(actor(c), parseOrThrow(v.object({ chargeId: v.string({ min: 1, max: 60 }), orderId: v.string({ min: 1, max: 60 }), type: v.enum(['sale', 'refund']), amount: v.number({ int: true, min: 1, max: 1_000_000_000 }), occurredAt: v.dateTime() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/settlements/import', async (c) => json(svc.importFile(actor(c), parseOrThrow(v.object({ fileName: v.string({ min: 1, max: 120 }), csv: v.string({ max: 5_000_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/reconciliations', async (c) => json(svc.run(actor(c), parseOrThrow(v.object({ from: v.date(), to: v.date() }), await readJson(c.req))), { status: 201 }));
  R.get('/api/reconciliations/:id', (c) => json(svc.get(rid(c))));
  R.get('/api/reconciliations/:id/items.csv', (c) => new Response(svc.csv(rid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/recon-items/:id/resolve', async (c) => json(svc.resolve(actor(c), Number(c.params.id), parseOrThrow(v.object({ note: v.string({ min: 1, max: 300 }) }), await readJson(c.req)).note)));
  R.post('/api/payouts', async (c) => json(svc.payout(actor(c), parseOrThrow(v.object({ amount: v.number({ int: true, min: 1, max: 10_000_000_000 }), paidOn: v.date(), settlementIds: v.array(v.string({ max: 40 }), { max: 24 }).optional() }), await readJson(c.req))), { status: 201 }));
  return { app, users, svc };
}
