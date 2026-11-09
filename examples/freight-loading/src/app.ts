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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'freight-loading', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const pid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  R.post('/api/shipments', async (c) => json(svc.addShipment(actor(c), parseOrThrow(v.object({ consignee: v.string({ min: 1, max: 80 }), distanceKm: v.number({ int: true, min: 1, max: 5000 }), deliverOn: v.date(), items: v.array(v.object({ id: v.string({ min: 1, max: 40 }), weight: v.number({ int: true, min: 0, max: 100_000 }), volume: v.number({ int: true, min: 0, max: 1_000_000 }), group: v.string({ max: 30 }).optional(), noMixWith: v.array(v.string({ max: 30 }), { max: 10 }).optional() }), { min: 1, max: 500 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/plans', async (c) => json(svc.createPlan(actor(c), parseOrThrow(v.object({ shipmentIds: v.array(v.string({ max: 40 }), { min: 1, max: 100 }) }), await readJson(c.req)).shipmentIds), { status: 201 }));
  R.get('/api/plans/:id', (c) => json(svc.get(pid(c))));
  R.get('/api/plans/:id/loads.csv', (c) => new Response(svc.csv(pid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/plans/:id/confirm', (c) => json(svc.confirm(actor(c), pid(c))));
  R.post('/api/plans/:id/cancel', (c) => json(svc.cancel(actor(c), pid(c))));
  return { app, users, svc };
}
