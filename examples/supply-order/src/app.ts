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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'supply-order', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const poId = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const skuOf = (c: Ctx) => c.params.sku!;
  const asOfOf = (c: Ctx) => { const x = c.url.searchParams.get('asOf') ?? undefined; if (x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new HttpError(422, 'asOf は YYYY-MM-DD で指定してください', 'invalid'); return x; };
  const sku = () => v.string({ pattern: /^[A-Z0-9-]{1,30}$/ });
  R.post('/api/suppliers', async (c) => json(svc.addSupplier(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), leadDays: v.number({ int: true, min: 1, max: 60 }), cutoffHour: v.number({ int: true, min: 0, max: 23 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/items', async (c) => json(svc.addItem(actor(c), parseOrThrow(v.object({ sku: sku(), name: v.string({ min: 1, max: 80 }), supplierId: v.number({ int: true, min: 1 }), lot: v.number({ int: true, min: 1, max: 100_000 }).optional(), moq: v.number({ int: true, min: 0, max: 1_000_000 }).optional(), maxStock: v.number({ int: true, min: 0, max: 10_000_000 }).optional(), serviceLevel: v.number({ min: 0.5, max: 0.999 }).optional(), onHand: v.number({ int: true, min: 0, max: 10_000_000 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.put('/api/items/:sku/sales', async (c) => json(svc.sell(actor(c), skuOf(c), parseOrThrow(v.object({ date: v.date(), qty: v.number({ int: true, min: 0, max: 1_000_000 }) }), await readJson(c.req)))));
  R.get('/api/items/:sku/position', (c) => json(svc.position(skuOf(c))));
  R.get('/api/proposals', (c) => json(svc.proposals(asOfOf(c))));
  R.get('/api/proposals.csv', (c) => new Response(svc.proposalsCsv(asOfOf(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/purchase-orders', async (c) => json(svc.createPo(actor(c), parseOrThrow(v.object({ supplierId: v.number({ int: true, min: 1 }), lines: v.array(v.object({ sku: sku(), qty: v.number({ int: true, min: 1, max: 10_000_000 }) }), { min: 1, max: 200 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/purchase-orders/:id/place', (c) => json(svc.place(actor(c), poId(c))));
  R.post('/api/purchase-orders/:id/cancel', (c) => json(svc.cancel(actor(c), poId(c))));
  R.post('/api/purchase-orders/:id/receive', async (c) => json(svc.receive(actor(c), poId(c), parseOrThrow(v.object({ receiptNo: v.string({ min: 1, max: 40 }), lines: v.array(v.object({ sku: sku(), qty: v.number({ int: true, min: 1, max: 10_000_000 }) }), { min: 1, max: 200 }) }), await readJson(c.req)))));
  R.put('/api/items/:sku/stock', async (c) => json(svc.count(actor(c), skuOf(c), parseOrThrow(v.object({ onHand: v.number({ int: true, min: 0, max: 10_000_000 }) }), await readJson(c.req)).onHand)));
  return { app, users, svc };
}
