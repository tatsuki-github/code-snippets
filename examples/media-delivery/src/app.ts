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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'media-delivery', accessTtlSec: cfg.accessTtlSec, allowRegistration: true, now: () => now().getTime() });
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

  const gid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const isoZ = () => v.string({ pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/ });
  R.post('/api/contents', async (c) => json(svc.createContent(actor(c), parseOrThrow(v.object({ title: v.string({ min: 1, max: 120 }), kind: v.enum(['video', 'ebook']), plans: v.array(v.string({ max: 30 }), { max: 10 }), priceYen: v.number({ int: true, min: 0, max: 1_000_000 }), rentalPriceYen: v.number({ int: true, min: 0, max: 1_000_000 }).optional(), publishedAt: isoZ().optional(), unpublishedAt: isoZ().optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/contents/:id/purchase', async (c) => json(svc.buy(actor(c), gid(c), parseOrThrow(v.object({ mode: v.enum(['buy', 'rent']) }), await readJson(c.req)).mode), { status: 201 }));
  R.post('/api/contents/:id/play', async (c) => json(svc.play(actor(c), gid(c), parseOrThrow(v.object({ deviceId: v.string({ min: 1, max: 64 }), sessionId: v.string({ min: 1, max: 64 }) }), await readJson(c.req)))));
  R.post('/api/playback/:id/stop', (c) => json({ stopped: svc.stop(actor(c), c.params.id!) }));
  R.post('/api/subscriptions', async (c) => json(svc.subscribe(actor(c), parseOrThrow(v.object({ plan: v.string({ min: 1, max: 30 }) }), await readJson(c.req)).plan), { status: 201 }));
  R.post('/api/subscriptions/:id/renew', async (c) => json(svc.renew(actor(c), gid(c), parseOrThrow(v.object({ expectedUntil: isoZ() }), await readJson(c.req)).expectedUntil)));
  R.post('/api/subscriptions/:id/cancel', (c) => json(svc.cancel(actor(c), gid(c))));
  R.post('/api/grants/:id/refund', (c) => json(svc.refund(actor(c), gid(c))));
  R.get('/api/library', (c) => json(svc.library(actor(c))));
  return { app, users, svc };
}
