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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'restaurant-orders', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const station = v.enum(['kitchen', 'drink'] as const);
  const qty = v.number({ int: true, min: 1, max: 99 });
  R.post('/api/menu', async (c) => json(svc.addMenuItem(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), priceExcl: v.number({ int: true, min: 0, max: 1_000_000 }), station, alcohol: v.boolean().optional() }), await readJson(c.req))), { status: 201 }));
  R.put('/api/menu/:id', async (c) => json(svc.updateMenuItem(actor(c), num(c), parseOrThrow(v.object({ priceExcl: v.number({ int: true, min: 0, max: 1_000_000 }).optional(), active: v.boolean().optional() }), await readJson(c.req)))));
  R.get('/api/menu', () => json(svc.listMenu()));
  R.post('/api/tables', async (c) => json(svc.addTable(actor(c), parseOrThrow(v.object({ label: v.string({ min: 1, max: 20 }), seats: v.number({ int: true, min: 1, max: 30 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/visits', async (c) => json(svc.open(actor(c), parseOrThrow(v.object({ tableId: v.number({ int: true, min: 1 }), guests: v.number({ int: true, min: 1, max: 60 }), service: v.enum(['dine_in', 'takeout'] as const).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/visits/:id/lines', async (c) => json(svc.order(actor(c), num(c), parseOrThrow(v.object({ items: v.array(v.object({ menuItemId: v.number({ int: true, min: 1 }), qty, note: v.string({ max: 100 }).optional() }), { min: 1, max: 30 }) }), await readJson(c.req)).items, c.req.headers.get('idempotency-key') ?? undefined), { status: 201 }));
  R.put('/api/lines/:id', async (c) => json(svc.lineEvent(actor(c), num(c), parseOrThrow(v.object({ event: v.enum(['start', 'serve', 'cancel'] as const) }), await readJson(c.req)).event)));
  R.get('/api/kitchen', (c) => json(svc.kitchen(parseOrThrow(v.object({ station }), { station: q(c, 'station') ?? 'kitchen' }).station)));
  R.get('/api/visits/:id/bill', (c) => json(svc.bill(num(c))));
  R.post('/api/visits/:id/split', async (c) => json(svc.split(num(c), parseOrThrow(v.object({ mode: v.enum(['even', 'weighted', 'items'] as const), people: v.array(v.string({ min: 1, max: 30 }), { min: 1, max: 30 }), weights: v.array(v.number({ min: 0.01, max: 1000 }), { max: 30 }).optional(), items: v.array(v.object({ lineId: v.number({ int: true, min: 1 }), eaters: v.array(v.string({ max: 30 }), { max: 30 }).optional() }), { max: 200 }).optional(), unit: v.number({ int: true, min: 1, max: 1000 }).optional(), payer: v.string({ max: 30 }).optional() }), await readJson(c.req)))));
  R.post('/api/visits/:id/pay', async (c) => {
    const key = c.req.headers.get('idempotency-key');
    if (!key) throw new HttpError(422, 'Idempotency-Key ヘッダーが必要です', 'invalid');
    return json(svc.pay(actor(c), num(c), parseOrThrow(v.object({ method: v.enum(['cash', 'card'] as const), amount: v.number({ int: true, min: 0, max: 10_000_000 }) }), await readJson(c.req)), key));
  });
  R.post('/api/visits/:id/void', (c) => json(svc.voidVisit(actor(c), num(c))));

  return { app, users, svc };
}
