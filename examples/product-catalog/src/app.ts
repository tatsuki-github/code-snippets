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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'product-catalog', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
  const num = (c: Ctx) => { const n = Number(c.params.n); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const at = (c: Ctx) => c.url.searchParams.get('at') ?? undefined;
  const fields = v.record(v.unknown(), { max: 100 });
  const isoZ = () => v.string({ pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/ });
  R.post('/api/products', async (c) => json(svc.create(actor(c), parseOrThrow(v.object({ sku: v.string({ pattern: /^[A-Z0-9-]{1,30}$/ }), fields }), await readJson(c.req))), { status: 201 }));
  R.post('/api/products/:id/versions', (c) => json(svc.newVersion(actor(c), pid(c)), { status: 201 }));
  R.put('/api/products/:id/versions/:n', async (c) => json(svc.edit(actor(c), pid(c), num(c), parseOrThrow(v.object({ fields }), await readJson(c.req)).fields)));
  R.post('/api/products/:id/versions/:n/submit', (c) => json(svc.submit(actor(c), pid(c), num(c))));
  R.post('/api/products/:id/versions/:n/reject', (c) => json(svc.reject(actor(c), pid(c), num(c))));
  R.post('/api/products/:id/versions/:n/approve', async (c) => json(svc.approve(actor(c), pid(c), num(c), parseOrThrow(v.object({ publishAt: isoZ(), unpublishAt: isoZ().optional() }), await readJson(c.req)))));
  R.post('/api/products/:id/unpublish', async (c) => json(svc.unpublish(actor(c), pid(c), parseOrThrow(v.object({ at: isoZ().optional() }), await readJson(c.req).catch(() => ({}))).at)));
  R.get('/api/products/:id', (c) => json(svc.live(pid(c), at(c))));
  R.get('/api/products/:id/timeline', (c) => json(svc.timelineOf(pid(c))));
  R.get('/api/products/:id/diff', (c) => json(svc.diff(pid(c), Number(c.url.searchParams.get('from')), Number(c.url.searchParams.get('to')))));
  R.get('/api/catalog', (c) => json(svc.catalog(at(c))));
  R.get('/api/catalog.csv', (c) => new Response(svc.catalogCsv(at(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  return { app, users, svc };
}
