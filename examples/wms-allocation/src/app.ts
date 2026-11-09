import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
import { createService, WmsError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };
const sku = () => v.string({ pattern: /^[A-Z0-9-]{1,30}$/ });

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'wms-allocation', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
      if (e instanceof WmsError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  R.post('/api/receipts', async (c) => json(svc.receive(actor(c), parseOrThrow(v.object({ sku: sku(), lotNo: v.string({ max: 40 }), location: v.string({ pattern: /^[A-Z]{1,2}(-\d{1,3}){1,3}$/ }), qty: v.number({ int: true, min: 1, max: 1_000_000 }), expiresOn: v.date().optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/orders', async (c) => json(svc.createOrder(actor(c), parseOrThrow(v.object({ customerId: v.number({ int: true, min: 1 }), shipOn: v.date(), lines: v.array(v.object({ sku: sku(), qty: v.number({ int: true, min: 1, max: 1_000_000 }) }), { min: 1, max: 200 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/orders/:id/allocate', (c) => json(svc.allocateOrder(actor(c), uuid(c))));
  R.post('/api/orders/:id/deallocate', (c) => json(svc.deallocate(actor(c), uuid(c))));
  R.post('/api/orders/:id/cancel', (c) => json(svc.cancel(actor(c), uuid(c))));
  R.post('/api/orders/:id/ship', (c) => json(svc.ship(actor(c), uuid(c))));
  R.get('/api/orders/:id/picking-list.csv', (c) => new Response(svc.pickingList(actor(c), uuid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.get('/api/stock/:sku', (c) => json(svc.stock(actor(c), c.params.sku!)));
  return { app, users, svc };
}
