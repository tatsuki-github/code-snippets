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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'subscription-box', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
  void q; void num; void uuid;

  const date = v.date();
  const items = v.array(v.object({ productId: v.number({ int: true, min: 1 }), qty: v.number({ int: true, min: 1, max: 99 }) }), { min: 1, max: 20 });
  R.post('/api/products', async (c) => json(svc.addProduct(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), priceExcl: v.number({ int: true, min: 0, max: 1_000_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/customers', async (c) => json(svc.addCustomer(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/subscriptions', async (c) => json(svc.subscribe(actor(c), parseOrThrow(v.object({ customerId: v.number({ int: true, min: 1 }), anchor: date, every: v.number({ int: true, min: 1, max: 52 }), unit: v.enum(['week', 'month'] as const), items }), await readJson(c.req))), { status: 201 }));
  R.get('/api/subscriptions/:id', (c) => json(svc.get(num(c))));
  R.post('/api/subscriptions/:id/skips', async (c) => json(svc.skip(actor(c), num(c), parseOrThrow(v.object({ nominal: date }), await readJson(c.req)).nominal), { status: 201 }));
  R.delete('/api/subscriptions/:id/skips/:nominal', (c) => json(svc.unskip(actor(c), num(c), c.params.nominal!)));
  R.post('/api/subscriptions/:id/pauses', async (c) => json(svc.pause(actor(c), num(c), parseOrThrow(v.object({ from: date, to: date }), await readJson(c.req))), { status: 201 }));
  R.delete('/api/subscriptions/:id/pauses/:pauseId', (c) => json(svc.resume(actor(c), num(c), num(c, 'pauseId'))));
  R.put('/api/subscriptions/:id/items', async (c) => json(svc.changeItems(actor(c), num(c), parseOrThrow(v.object({ items }), await readJson(c.req)).items)));
  R.post('/api/subscriptions/:id/cancel', (c) => json(svc.cancel(actor(c), num(c))));
  R.get('/api/subscriptions/:id/orders', (c) => json(svc.orders(num(c))));
  R.post('/api/jobs/confirm-orders', async (c) => json(svc.confirmOrders(actor(c), parseOrThrow(v.object({ date: date.optional() }), await readJson(c.req)).date)));
  R.put('/api/orders/:id', async (c) => json(svc.setOrderStatus(actor(c), num(c), parseOrThrow(v.object({ status: v.enum(['shipped', 'cancelled'] as const) }), await readJson(c.req)).status)));

  return { app, users, svc };
}
